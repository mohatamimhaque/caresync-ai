<?php
declare(strict_types=1);

require_once __DIR__ . '/../config/bootstrap.php';
require_once __DIR__ . '/../services/GroqService.php';
require_once __DIR__ . '/../services/StateService.php';

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$action = strtolower(trim((string) ($_GET['action'] ?? '')));

function generateSessionKey(): string
{
    return 'cs_chat_' . bin2hex(random_bytes(12));
}

function generateClientId(string $prefix): string
{
    return $prefix . '-' . bin2hex(random_bytes(6));
}

/**
 * Server-side PII redaction safeguard (never relies solely on client-side redaction).
 */
function sanitizePromptServerSide(string $text, array $profile, bool $enabled): string
{
    if (!$enabled) {
        return $text;
    }
    $s = preg_replace('/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i', '[REDACTED_EMAIL]', $text) ?? $text;
    $s = preg_replace('/\b\d{3}-\d{2}-\d{4}\b/', '[REDACTED_ID]', $s) ?? $s;
    $s = preg_replace('/\b(?:MRN|NID|ID)[:\s#-]*\d{5,14}\b/i', '[REDACTED_RECORD_ID]', $s) ?? $s;
    $s = preg_replace('/\b(?:DOB|Born)[:\s]*\d{1,4}[-\/]\d{1,2}[-\/]\d{2,4}\b/i', '[REDACTED_DOB]', $s) ?? $s;
    $s = preg_replace('/(?:\+?\d[\d\s\-()]{7,}\d)/', '[REDACTED_PHONE]', $s) ?? $s;
    $s = preg_replace('/\b\d{1,5}\s+[A-Za-z0-9.\s]{2,28}\s(?:Street|St|Avenue|Ave|Road|Rd|Boulevard|Blvd|Lane|Ln|Drive|Dr)\b/i', '[REDACTED_ADDRESS]', $s) ?? $s;

    $sensitiveNames = [];
    $displayName = trim((string) ($profile['displayName'] ?? ''));
    if ($displayName !== '') {
        $sensitiveNames[] = $displayName;
        foreach (preg_split('/\s+/u', $displayName, -1, PREG_SPLIT_NO_EMPTY) ?: [] as $part) {
            if (mb_strlen($part) >= 3) {
                $sensitiveNames[] = $part;
            }
        }
    }
    $emergencyName = trim((string) ($profile['emergencyContactName'] ?? ''));
    if ($emergencyName !== '' && mb_strlen($emergencyName) >= 2) {
        $sensitiveNames[] = $emergencyName;
        foreach (preg_split('/\s+/u', $emergencyName, -1, PREG_SPLIT_NO_EMPTY) ?: [] as $part) {
            if (mb_strlen($part) >= 3) {
                $sensitiveNames[] = $part;
            }
        }
    }

    $uniqueNames = array_values(array_unique($sensitiveNames));
    usort($uniqueNames, static fn(string $a, string $b): int => mb_strlen($b) <=> mb_strlen($a));

    foreach ($uniqueNames as $name) {
        if (mb_strlen($name) < 2) {
            continue;
        }
        $quoted = preg_quote($name, '/');
        $isAscii = preg_match('/^[\x00-\x7F]+$/', $name) === 1;
        $pattern = $isAscii ? '/\b' . $quoted . '\b/i' : '/' . $quoted . '/iu';
        $s = preg_replace($pattern, '[REDACTED_NAME]', $s) ?? $s;
    }

    return $s;
}

/**
 * Deterministic emergency red-flag detector (always enforced regardless of LLM output).
 */
function detectDeterministicEmergency(string $text): bool
{
    $lower = mb_strtolower($text);
    $redFlags = [
        'chest pain', 'crushing chest', 'chest tightness', 'shortness of breath', "can't breathe", 'cannot breathe',
        'difficulty breathing', 'not breathing', 'fainting', 'passed out', 'unconscious',
        'slurred speech', 'face drooping', 'arm weakness', 'stroke', 'heart attack', 'seizure',
        'suicidal', 'kill myself', 'self-harm', 'overdose', 'severe bleeding', 'coughing blood', 'vomiting blood',
        'anaphylaxis', 'throat swelling', 'hypertensive crisis',
        'বুকে ব্যথা', 'শ্বাসকষ্ট', 'অজ্ঞান', 'কথা জড়িয়ে', 'হার্ট অ্যাটাক', 'স্ট্রোক', 'খিঁচুনি', 'রক্তবমি',
    ];
    foreach ($redFlags as $kw) {
        if (str_contains($lower, $kw)) {
            return true;
        }
    }

    // Regex blood pressure crisis detection: e.g. 180/120, 195/110, 165/125 mmHg
    if (preg_match_all('/\b(\d{2,3})\s*\/\s*(\d{2,3})\b/', $lower, $matches, PREG_SET_ORDER)) {
        foreach ($matches as $m) {
            $sys = (int) $m[1];
            $dia = (int) $m[2];
            if ($sys > $dia && $sys <= 300 && $dia >= 40 && $dia <= 200 && ($sys >= 180 || $dia >= 120)) {
                return true;
            }
        }
    }

    // Standalone elevated systolic mention: e.g. "bp 190", "blood pressure 205"
    if (preg_match('/\b(?:bp|blood\s+pressure)\s*(?:is|of|:|=|at)?\s*(\d{3})\b/i', $lower, $m)) {
        $sys = (int) $m[1];
        if ($sys >= 180 && $sys <= 300) {
            return true;
        }
    }

    return false;
}

function buildPatientContextSummary(array $state): array
{
    $vitals = $state['vitalsSeries'] ?? [];
    $latest = !empty($vitals) ? $vitals[count($vitals) - 1] : null;
    $meds = array_values(array_filter($state['medications'] ?? [], static fn($m) => !empty($m['active'])));
    $labs = $state['labResults'] ?? [];
    $weights = $state['weightHistory'] ?? [];
    $latestWeight = !empty($weights) ? $weights[count($weights) - 1] : null;

    $refs = [];
    $lines = [];

    if ($latest) {
        $bpStr = sprintf('%d/%d mmHg', $latest['systolic'], $latest['diastolic']);
        $refs[] = "Recorded BP: {$bpStr}";
        $refs[] = sprintf('Pulse: %d bpm · Glucose: %d mg/dL', $latest['hr'], $latest['glucose']);
        $lines[] = sprintf(
            'Latest vitals (%s): Blood Pressure %s, Heart Rate %d bpm, Glucose %d mg/dL, Medication Adherence %d%%.',
            $latest['date'],
            $bpStr,
            $latest['hr'],
            $latest['glucose'],
            $latest['adherence']
        );
    }

    if ($latestWeight) {
        $lines[] = sprintf('Latest weight (%s): %.1f kg (target %.1f kg).', $latestWeight['date'], $latestWeight['kg'], (float) ($state['weightTargetKg'] ?? 0));
    }

    if (!empty($meds)) {
        $medList = [];
        foreach ($meds as $m) {
            $label = trim($m['name'] . ' ' . $m['dosage']);
            $medList[] = sprintf('%s (%s, adherence %d%%)', $label, $m['frequency'], $m['adherencePct']);
            if (count($refs) < 6) {
                $refs[] = $label;
            }
        }
        $lines[] = 'Active medications: ' . implode('; ', $medList) . '.';
    } else {
        $lines[] = 'Active medications: none recorded.';
    }

    if (!empty($labs)) {
        $labList = array_map(
            static fn($l) => sprintf('%s: %s %s (%s)', $l['testName'], $l['result'], $l['unit'], $l['statusLabel']),
            array_slice($labs, 0, 8)
        );
        $lines[] = 'Recent lab results: ' . implode('; ', $labList) . '.';
    }

    return [
        'text' => !empty($lines) ? implode("\n", $lines) : 'No clinical vitals or medications recorded yet.',
        'refs' => $refs,
    ];
}

try {
    $pdo = Database::getConnection();
    $userId = resolveSessionUserId($pdo, false);
    if ($userId === null) {
        jsonError('Authentication required.', 401);
    }

    if ($method === 'GET') {
        $state = StateService::loadUserState($pdo, $userId);
        jsonSuccess([
            'chatThreads'    => $state['chatThreads'],
            'activeThreadId' => $state['activeThreadId'],
        ]);
    }

    if ($method === 'DELETE') {
        $threadId = trim((string) ($_GET['threadId'] ?? ''));
        if ($threadId === '') {
            $body = getJsonBody();
            $threadId = trim((string) ($body['threadId'] ?? ''));
        }
        if ($threadId === '') {
            jsonError('threadId is required.', 422);
        }

        $pdo->prepare('DELETE FROM chat_threads WHERE user_id = ? AND client_id = ?')->execute([$userId, $threadId]);

        $nextThread = $pdo->prepare('SELECT client_id FROM chat_threads WHERE user_id = ? ORDER BY sort_order ASC, id DESC LIMIT 1');
        $nextThread->execute([$userId]);
        $nextClientId = $nextThread->fetchColumn() ?: null;

        $pdo->prepare('UPDATE users SET active_thread_client_id = ? WHERE id = ?')->execute([$nextClientId, $userId]);

        $state = StateService::loadUserState($pdo, $userId);
        jsonSuccess(['deleted' => true, 'state' => $state]);
    }

    if ($method !== 'POST') {
        jsonError('Method not allowed.', 405);
    }

    $body = getJsonBody();

    // Create a fresh session with auto-generated session_key in MySQL (sorted newest-first)
    if ($action === 'new') {
        $rawLang = $body['language'] ?? 'en';
        $lang = in_array($rawLang, ['en', 'bn'], true) ? $rawLang : 'en';
        $clientId = generateClientId('thread');
        $sessionKey = generateSessionKey();
        $defaultTitle = $lang === 'bn' ? 'নতুন স্বাস্থ্য সেশন' : 'New Health Session';

        $pdo->beginTransaction();
        try {
            $pdo->prepare('UPDATE chat_threads SET sort_order = sort_order + 1 WHERE user_id = ?')->execute([$userId]);
            $stmt = $pdo->prepare(
                'INSERT INTO chat_threads (user_id, client_id, session_key, title, updated_at_label, sort_order)
                 VALUES (?, ?, ?, ?, ?, 1)'
            );
            $stmt->execute([$userId, $clientId, $sessionKey, $defaultTitle, 'Just now']);
            $pdo->prepare('UPDATE users SET active_thread_client_id = ? WHERE id = ?')->execute([$clientId, $userId]);
            $pdo->commit();
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            throw $e;
        }

        $state = StateService::loadUserState($pdo, $userId);
        jsonSuccess([
            'threadId'   => $clientId,
            'sessionKey' => $sessionKey,
            'title'      => $defaultTitle,
            'state'      => $state,
        ], 201);
    }

    $rawUserText = trim((string) ($body['rawMessage'] ?? ($body['message'] ?? ($body['text'] ?? ''))));
    $clientSanitized = trim((string) ($body['message'] ?? $rawUserText));
    $threadClientId = trim((string) ($body['threadId'] ?? ''));
    $privacyAudit = is_array($body['privacyAudit'] ?? null) ? $body['privacyAudit'] : [
        'redactionCount' => 0,
        'categories'     => [],
        'sanitizedText'  => $clientSanitized,
    ];
    $rawLang = $body['language'] ?? 'en';
    $lang = in_array($rawLang, ['en', 'bn'], true) ? $rawLang : 'en';

    if ($clientSanitized === '') {
        jsonError('Message text is required.', 422);
    }

    $state = StateService::loadUserState($pdo, $userId);
    $piiEnabled = (bool) ($state['settings']['piiRedactionEnabled'] ?? true);
    $sanitizedMessage = sanitizePromptServerSide($clientSanitized, $state['profile'] ?? [], $piiEnabled);
    $privacyAudit['sanitizedText'] = $sanitizedMessage;

    // Load authoritative conversation history directly from MySQL (never trust client history)
    $dbHistory = [];
    if ($threadClientId !== '') {
        $thStmt = $pdo->prepare('SELECT id FROM chat_threads WHERE user_id = ? AND client_id = ? LIMIT 1');
        $thStmt->execute([$userId, $threadClientId]);
        $existingThreadDbId = $thStmt->fetchColumn();
        if ($existingThreadDbId) {
            $hStmt = $pdo->prepare('SELECT role, message_text, privacy_audit_json FROM chat_messages WHERE thread_id = ? ORDER BY sort_order DESC, id DESC LIMIT 8');
            $hStmt->execute([(int) $existingThreadDbId]);
            $rows = array_reverse($hStmt->fetchAll());
            foreach ($rows as $hr) {
                $pa = $hr['privacy_audit_json'] ? json_decode((string) $hr['privacy_audit_json'], true) : null;
                $histText = ($hr['role'] === 'user' && is_array($pa) && !empty($pa['sanitizedText']))
                    ? (string) $pa['sanitizedText']
                    : (string) $hr['message_text'];
                $dbHistory[] = [
                    'role'    => $hr['role'] === 'assistant' ? 'assistant' : 'user',
                    'content' => sanitizePromptServerSide($histText, $state['profile'] ?? [], $piiEnabled),
                ];
            }
        }
    }

    $ctx = buildPatientContextSummary($state);
    $langInstruction = $lang === 'bn'
        ? 'Respond in clear, professional Bengali (বাংলা), keeping medication names and medical units accurate.'
        : 'Respond in clear, structured, professional English with a calm clinical tone.';

    $systemPrompt = <<<PROMPT
You are CareSync AI, a professional, privacy-first personal health companion powered by Groq.
Deliver clear, executive-grade, evidence-informed educational health guidance grounded ONLY in the patient's anonymized MySQL health profile below.
Never diagnose conditions or prescribe/change medication doses.
{$langInstruction}

Patient Anonymized Clinical Context (MySQL database — identifiers redacted):
{$ctx['text']}

Formatting instructions for the "reply" field (use rich Markdown cleanly when helpful):
- Use concise headings (### Section Title) and short readable paragraphs.
- Highlight the most important clinical takeaway using ==highlighted text==.
- Use **strong bold** for key metrics, drug names, and action items.
- Use bullet lists (- item) and numbered steps (1. item) for actionable guidance.
- Use subscript (~text~) and superscript (^text^) for clinical/scientific notations when relevant (e.g., HbA~1c~, SpO~2~, H~2~O, kg/m^2^, 10^3^/µL).
- Use <small>brief clinical reference note</small> for subtle supporting context.
- Include a compact Markdown table (| Metric | Your Value | Clinical Note |) whenever summarizing vitals, lab markers, or medication schedules.

You MUST return a valid JSON object matching this exact schema:
{
  "chatTitle": "Concise, professional 3 to 6 word clinical session title (no quotes, no trailing period)",
  "reply": "Richly formatted clinical Markdown response following the formatting instructions above.",
  "contextReferenced": ["Short labels of patient readings/medications/labs referenced"],
  "safetyWarning": "Concise clinical safety note (or urgent emergency guidance if red-flag symptoms are mentioned).",
  "questionsForClinician": ["2 to 3 focused questions the patient can ask their doctor"],
  "suggestedFollowUps": ["3 concise, natural next questions the patient can click to ask CareSync AI next"],
  "emergencyEscalation": { "triggered": false }
}
Set "emergencyEscalation": { "triggered": true } ONLY if acute emergency red-flag symptoms are described.
PROMPT;

    $groqMessages = array_merge(
        [['role' => 'system', 'content' => $systemPrompt]],
        $dbHistory,
        [['role' => 'user', 'content' => $sanitizedMessage]]
    );

    $deterministicUrgent = detectDeterministicEmergency($rawUserText) || detectDeterministicEmergency($sanitizedMessage);
    $model = 'fallback';
    $provider = 'groq';

    try {
        $groqResult = GroqService::chatJson($groqMessages, 0.3, 2400);
        $model = (string) ($groqResult['__model'] ?? 'openai/gpt-oss-120b');
    } catch (Throwable $groqErr) {
        $provider = 'fallback';
        $groqResult = [
            'chatTitle'             => $lang === 'bn' ? 'স্বাস্থ্য পরামর্শ সেশন' : 'Health Guidance Session',
            'reply'                 => $deterministicUrgent
                ? ($lang === 'bn'
                    ? '==জরুরি সতর্কতা:== আপনার বর্ণিত উপসর্গগুলো জরুরি চিকিৎসা মূল্যায়নের প্রয়োজন হতে পারে। অনুগ্রহ করে অবিলম্বে জরুরি চিকিৎসা সেবা নিন।'
                    : '==Urgent Notice:== The symptoms you described may require immediate medical evaluation. Please contact emergency medical services right away.')
                : ($lang === 'bn'
                    ? 'Groq AI সার্ভার এই মুহূর্তে ব্যস্ত রয়েছে। আপনার ডাটাবেস তথ্য সুরক্ষিত আছে — অনুগ্রহ করে একটু পরে পুনরায় চেষ্টা করুন।'
                    : 'Groq AI is temporarily unreachable. Your database health profile is intact — please retry in a moment or review your readings with your clinician.'),
            'contextReferenced'     => $ctx['refs'],
            'safetyWarning'         => $lang === 'bn'
                ? 'জরুরি উপসর্গে অবিলম্বে চিকিৎসকের পরামর্শ নিন।'
                : 'Seek immediate medical attention for any urgent or worsening symptoms.',
            'questionsForClinician' => [],
            'suggestedFollowUps'    => [],
            'emergencyEscalation'   => ['triggered' => $deterministicUrgent],
        ];
    }

    $replyText = trim((string) ($groqResult['reply'] ?? ($groqResult['__raw'] ?? 'No response received.')));
    $contextRefs = is_array($groqResult['contextReferenced'] ?? null) && !empty($groqResult['contextReferenced'])
        ? array_values($groqResult['contextReferenced'])
        : $ctx['refs'];
    $safetyWarning = trim((string) ($groqResult['safetyWarning'] ?? ($lang === 'bn'
        ? 'শুধুমাত্র তথ্যমূলক সহায়তা: জরুরি উপসর্গে অবিলম্বে চিকিৎসকের পরামর্শ নিন।'
        : 'Educational support only — discuss clinical decisions with your licensed clinician.')));
    $questions = is_array($groqResult['questionsForClinician'] ?? null)
        ? array_values($groqResult['questionsForClinician'])
        : [];
    $suggestedFollowUps = is_array($groqResult['suggestedFollowUps'] ?? null) && !empty($groqResult['suggestedFollowUps'])
        ? array_values(array_slice($groqResult['suggestedFollowUps'], 0, 3))
        : ($lang === 'bn'
            ? ['আমার বর্তমান ওষুধের সময়সূচী কি ঠিক আছে?', 'আমার সাম্প্রতিক ল্যাব রিপোর্টগুলো সংক্ষেপে ব্যাখ্যা করো', 'রক্তচাপ নিয়ন্ত্রণে দৈনন্দিন কোন অভ্যাসগুলো সহায়ক?']
            : ['How do my latest lab results compare to my vitals?', 'What daily habits best support my current medication plan?', 'Prepare a 3-point summary for my next doctor visit']);

    $isUrgent = $deterministicUrgent || !empty($groqResult['emergencyEscalation']['triggered']);

    $autoTitle = trim((string) ($groqResult['chatTitle'] ?? ''));
    $autoTitle = trim($autoTitle, " \t\n\r\0\x0B\"'.,:");
    if ($autoTitle === '') {
        $autoTitle = mb_substr($sanitizedMessage, 0, 44);
        if (mb_strlen($sanitizedMessage) > 44) {
            $autoTitle .= '…';
        }
    }

    $pdo->beginTransaction();
    try {
        $threadRow = null;
        if ($threadClientId !== '') {
            $stmt = $pdo->prepare('SELECT id, client_id, session_key, title FROM chat_threads WHERE user_id = ? AND client_id = ? LIMIT 1');
            $stmt->execute([$userId, $threadClientId]);
            $threadRow = $stmt->fetch() ?: null;
        }

        $nowTime = date('H:i');

        if ($threadRow) {
            $threadDbId = (int) $threadRow['id'];
            $sessionKey = (string) $threadRow['session_key'];
            $existingTitle = (string) $threadRow['title'];

            $msgCountStmt = $pdo->prepare('SELECT COUNT(*) FROM chat_messages WHERE thread_id = ?');
            $msgCountStmt->execute([$threadDbId]);
            $existingMsgCount = (int) $msgCountStmt->fetchColumn();

            $isGenericTitle = in_array($existingTitle, ['New conversation', 'New Health Session', 'নতুন কথোপকথন', 'নতুন স্বাস্থ্য সেশন'], true);
            $finalTitle = ($existingMsgCount === 0 || $isGenericTitle) ? $autoTitle : $existingTitle;

            $pdo->prepare('UPDATE chat_threads SET title = ?, updated_at_label = ? WHERE id = ?')
                ->execute([$finalTitle, $nowTime, $threadDbId]);
        } else {
            $threadClientId = $threadClientId !== '' ? $threadClientId : generateClientId('thread');
            $sessionKey = generateSessionKey();
            $finalTitle = $autoTitle;

            $pdo->prepare('UPDATE chat_threads SET sort_order = sort_order + 1 WHERE user_id = ?')->execute([$userId]);
            $stmt = $pdo->prepare(
                'INSERT INTO chat_threads (user_id, client_id, session_key, title, updated_at_label, sort_order)
                 VALUES (?, ?, ?, ?, ?, 1)'
            );
            $stmt->execute([$userId, $threadClientId, $sessionKey, $finalTitle, $nowTime]);
            $threadDbId = (int) $pdo->lastInsertId();
        }

        $maxSortStmt = $pdo->prepare('SELECT COALESCE(MAX(sort_order), 0) FROM chat_messages WHERE thread_id = ?');
        $maxSortStmt->execute([$threadDbId]);
        $maxSort = (int) $maxSortStmt->fetchColumn();

        $userMsgId = generateClientId('m');
        $asstMsgId = generateClientId('m');

        $ins = $pdo->prepare(
            'INSERT INTO chat_messages (thread_id, client_id, role, message_text, timestamp_label, context_referenced_json, safety_warning, questions_for_clinician_json, citations_json, privacy_audit_json, sort_order)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
        );

        $ins->execute([
            $threadDbId,
            $userMsgId,
            'user',
            $rawUserText,
            $nowTime,
            null,
            null,
            null,
            null,
            json_encode($privacyAudit, JSON_UNESCAPED_UNICODE),
            $maxSort + 1,
        ]);

        $ins->execute([
            $threadDbId,
            $asstMsgId,
            'assistant',
            $replyText,
            $nowTime,
            json_encode($contextRefs, JSON_UNESCAPED_UNICODE),
            $safetyWarning,
            json_encode($questions, JSON_UNESCAPED_UNICODE),
            json_encode([
                'followUps'           => $suggestedFollowUps,
                'provider'            => $provider,
                'model'               => $model,
                'emergencyEscalation' => ['triggered' => $isUrgent],
            ], JSON_UNESCAPED_UNICODE),
            json_encode($privacyAudit, JSON_UNESCAPED_UNICODE),
            $maxSort + 2,
        ]);

        $pdo->prepare('UPDATE users SET active_thread_client_id = ? WHERE id = ?')->execute([$threadClientId, $userId]);

        if ($isUrgent) {
            $pdo->prepare('DELETE FROM emergency_alerts WHERE user_id = ?')->execute([$userId]);
            $pdo->prepare('INSERT INTO emergency_alerts (user_id, title, body, is_active) VALUES (?, ?, ?, 1)')
                ->execute([
                    $userId,
                    'Urgent Symptom Alert',
                    'Your recent chat message described potential emergency symptoms. Please seek immediate medical attention.',
                ]);
        }

        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $e;
    }

    $updatedState = StateService::loadUserState($pdo, $userId);

    http_response_code(200);
    echo json_encode([
        'ok'                    => true,
        'threadId'              => $threadClientId,
        'sessionKey'            => $sessionKey,
        'title'                 => $finalTitle,
        'reply'                 => $replyText,
        'contextReferenced'     => $contextRefs,
        'safetyWarning'         => $safetyWarning,
        'questionsForClinician' => $questions,
        'suggestedFollowUps'    => $suggestedFollowUps,
        'emergencyEscalation'   => ['triggered' => $isUrgent],
        'citations'             => [],
        'sanitizedPromptSent'   => $sanitizedMessage,
        'provider'              => $provider,
        'model'                 => $model,
        'state'                 => $updatedState,
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
} catch (Throwable $e) {
    jsonError('AI Chat temporarily unavailable.', 502);
}
