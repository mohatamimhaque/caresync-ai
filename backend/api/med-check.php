<?php
declare(strict_types=1);

require_once __DIR__ . '/../config/bootstrap.php';
require_once __DIR__ . '/../services/GroqService.php';

$method = $_SERVER['REQUEST_METHOD'] ?? 'POST';

/**
 * Deterministic high-priority drug-interaction safety guardrails (always enforced even if LLM is offline).
 */
function runDeterministicInteractionRules(array $meds, bool $isBn): array
{
    $joined = mb_strtolower(implode(' | ', $meds));
    $highPriority = [];
    $moderate = [];
    $questions = [];

    $hasWarfarin = str_contains($joined, 'warfarin') || str_contains($joined, 'coumadin') || str_contains($joined, 'apixaban') || str_contains($joined, 'rivaroxaban');
    $hasAspirinOrNsaid = str_contains($joined, 'aspirin') || str_contains($joined, 'ibuprofen') || str_contains($joined, 'naproxen') || str_contains($joined, 'diclofenac') || str_contains($joined, 'ketorolac');
    $hasPde5 = str_contains($joined, 'sildenafil') || str_contains($joined, 'tadalafil') || str_contains($joined, 'vardenafil');
    $hasNitrate = str_contains($joined, 'nitroglycerin') || str_contains($joined, 'isosorbide') || str_contains($joined, 'nitrate');
    $hasAce = str_contains($joined, 'lisinopril') || str_contains($joined, 'enalapril') || str_contains($joined, 'ramipril') || str_contains($joined, 'losartan') || str_contains($joined, 'valsartan');
    $hasPotassium = str_contains($joined, 'potassium') || str_contains($joined, 'spironolactone');
    $hasThyroid = str_contains($joined, 'levothyroxine');
    $hasCalciumOrIron = str_contains($joined, 'calcium') || str_contains($joined, 'iron') || str_contains($joined, 'ferrous');
    $hasMao = str_contains($joined, 'phenelzine') || str_contains($joined, 'tranylcypromine') || str_contains($joined, 'linezolid');
    $hasSsri = str_contains($joined, 'fluoxetine') || str_contains($joined, 'sertraline') || str_contains($joined, 'escitalopram') || str_contains($joined, 'citalopram');

    if ($hasPde5 && $hasNitrate) {
        $highPriority[] = $isBn
            ? 'উচ্চ-ঝুঁকিপূর্ণ সতর্কতা (PDE5 ইনহিবিটর + নাইট্রেট): Sildenafil/Tadalafil এবং Nitroglycerin/নাইট্রেট একসাথে ব্যবহারে প্রাণঘাতী মাত্রায় রক্তচাপ কমে যেতে পারে। অবিলম্বে চিকিৎসক বা ফার্মাসিস্টের সাথে পর্যালোচনা করুন।'
            : 'CRITICAL INTERACTION (PDE5 inhibitor + Nitrate): Combining Sildenafil/Tadalafil with Nitroglycerin or nitrates can cause life-threatening hypotension. Review immediately with a physician or pharmacist.';
        $questions[] = $isBn
            ? 'নাইট্রেট ওষুধ চলমান থাকায় আমার জন্য নিরাপদ বিকল্প কী?'
            : 'Given my nitrate prescription, what safe alternatives should I discuss immediately?';
    }

    if ($hasWarfarin && $hasAspirinOrNsaid) {
        $highPriority[] = $isBn
            ? 'উচ্চ-ঝুঁকিপূর্ণ সতর্কতা (অ্যান্টিকোয়াগুল্যান্ট + অ্যাসপিরিন/NSAID): Warfarin/রক্ত পাতলা করার ওষুধের সাথে Aspirin বা NSAID একসাথে নিলে গুরুতর রক্তপাতের (GI bleeding) ঝুঁকি উল্লেখযোগ্যভাবে বেড়ে যায়।'
            : 'CRITICAL INTERACTION (Anticoagulant + Aspirin/NSAID): Combining Warfarin/DOACs with Aspirin or NSAIDs substantially increases the risk of major gastrointestinal or internal bleeding. Verify whether dual therapy is explicitly intended.';
        $questions[] = $isBn
            ? 'আমার রক্ত পাতলা করার ওষুধের সাথে অ্যাসপিরিন বা ব্যথানাশক কি নিরাপদ, নাকি INR/রক্তপাত পর্যবেক্ষণ প্রয়োজন?'
            : 'Is combining my anticoagulant with aspirin/NSAID intentionally prescribed, and do I need closer bleeding/INR monitoring?';
    }

    if ($hasMao && $hasSsri) {
        $highPriority[] = $isBn
            ? 'উচ্চ-ঝুঁকিপূর্ণ সতর্কতা (MAOI + SSRI): এই দুটি ওষুধ একসাথে ব্যবহারে সেরোটোনিন সিন্ড্রোমের মারাত্মক ঝুঁকি থাকে।'
            : 'CRITICAL INTERACTION (MAOI + SSRI): Combining these agents carries a severe risk of serotonin syndrome. Seek immediate pharmacist/physician review.';
    }

    if ($hasAce && $hasPotassium) {
        $moderate[] = $isBn
            ? 'পটাশিয়াম সতর্কতা (ACEi/ARB + পটাশিয়াম/Spironolactone): রক্তে পটাশিয়ামের মাত্রা (hyperkalemia) বেড়ে যাওয়ার ঝুঁকি রয়েছে।'
            : 'Potassium elevation risk (ACEi/ARB + Potassium/Spironolactone): Concurrent use can raise serum potassium (hyperkalemia); periodic electrolyte monitoring is important.';
        $questions[] = $isBn
            ? 'আমার রক্তের পটাশিয়াম ও কিডনি ফাংশন (eGFR) কবে পরীক্ষা করা উচিত?'
            : 'When should my serum potassium and kidney function (eGFR) next be checked?';
    }

    if ($hasAce && $hasAspirinOrNsaid) {
        $moderate[] = $isBn
            ? 'ACEi/ARB + NSAID মিথস্ক্রিয়া: NSAID ব্যথানাশক রক্তচাপ নিয়ন্ত্রণ কমিয়ে দিতে পারে এবং কিডনির ওপর চাপ ফেলতে পারে।'
            : 'ACEi/ARB + NSAID interaction: NSAIDs can blunt blood pressure control and add renal strain when paired with ACE inhibitors or ARBs.';
        $questions[] = $isBn
            ? 'আমার রক্তচাপের ওষুধের সাথে কোন ব্যথানাশক সবচেয়ে নিরাপদ?'
            : 'Which over-the-counter pain reliever is safest alongside my blood pressure medication?';
    }

    if ($hasThyroid && $hasCalciumOrIron) {
        $moderate[] = $isBn
            ? 'Levothyroxine শোষণ ব্যবধান: ক্যালসিয়াম বা আয়রন সাপ্লিমেন্ট থেকে Levothyroxine কমপক্ষে ৪ ঘণ্টা ব্যবধানে গ্রহণ করুন।'
            : 'Levothyroxine absorption spacing: Separate Levothyroxine from calcium or iron supplements by at least 4 hours to avoid reduced absorption.';
        $questions[] = $isBn
            ? 'Levothyroxine এবং সাপ্লিমেন্টের মধ্যকার সময়ের ব্যবধান কি সঠিকভাবে মানা হচ্ছে?'
            : 'Is my current spacing between Levothyroxine and mineral supplements optimal?';
    }

    return [
        'highPriority' => $highPriority,
        'moderate'     => $moderate,
        'questions'    => $questions,
    ];
}

try {
    $pdo = Database::getConnection();
    $userId = resolveSessionUserId($pdo, false);
    if ($userId === null) {
        jsonError('Authentication required.', 401);
    }

    if ($method !== 'POST') {
        jsonError('Method not allowed.', 405);
    }

    $body = getJsonBody();
    $meds = is_array($body['medications'] ?? null)
        ? array_values(array_filter(array_map(static fn($m) => trim((string) $m), $body['medications'])))
        : [];
    $rawLang = $body['language'] ?? 'en';
    $lang = in_array($rawLang, ['en', 'bn'], true) ? $rawLang : 'en';
    $isBn = ($lang === 'bn');

    if (empty($meds)) {
        jsonError($isBn ? 'পর্যালোচনার জন্য অন্তত একটি সক্রিয় ওষুধ প্রয়োজন।' : 'At least one active medication is required for interaction review.', 422);
    }

    $rules = runDeterministicInteractionRules($meds, $isBn);
    $medListStr = implode(', ', $meds);
    $langInst = $isBn
        ? 'Write summary, findings, and clinicianQuestions in clear, natural Bengali (বাংলা), keeping drug names accurate.'
        : 'Write summary, findings, and clinicianQuestions in clear, concise clinical English.';

    $groqParsed = null;
    try {
        $sysPrompt = <<<PROMPT
You are a clinical pharmacology decision-support assistant.
Analyze the active medication list below for drug-drug interactions, therapeutic duplications, timing/absorption conflicts, and key label monitoring precautions.
Never tell the patient to stop a prescription on their own; always frame guidance for clinician/pharmacist review.
{$langInst}

Return ONLY a valid JSON object with this exact schema:
{
  "safetyState": "no_finding" | "review_recommended" | "potential_interaction" | "high_priority_warning",
  "summary": "1-2 sentence clinical overview of the medication list.",
  "findings": ["Concise, specific interaction or monitoring bullet points"],
  "clinicianQuestions": ["2-3 practical questions for the patient's doctor or pharmacist"]
}
PROMPT;

        $groqParsed = GroqService::chatJson([
            ['role' => 'system', 'content' => $sysPrompt],
            ['role' => 'user', 'content' => 'Active medications: ' . $medListStr],
        ], 0.15, 1100);
    } catch (Throwable $e) {
        $groqParsed = null;
    }

    $severityRank = [
        'no_finding'            => 0,
        'review_recommended'    => 1,
        'potential_interaction' => 2,
        'high_priority_warning' => 3,
    ];

    $aiState = is_array($groqParsed) && isset($severityRank[$groqParsed['safetyState'] ?? ''])
        ? (string) $groqParsed['safetyState']
        : 'review_recommended';

    $ruleState = !empty($rules['highPriority'])
        ? 'high_priority_warning'
        : (!empty($rules['moderate']) ? 'potential_interaction' : 'no_finding');

    // Always take the MORE conservative (higher-severity) state between deterministic rules and Groq AI
    $finalState = ($severityRank[$ruleState] >= $severityRank[$aiState]) ? $ruleState : $aiState;

    $aiFindings = is_array($groqParsed['findings'] ?? null) ? array_values($groqParsed['findings']) : [];
    $aiQuestions = is_array($groqParsed['clinicianQuestions'] ?? null) ? array_values($groqParsed['clinicianQuestions']) : [];

    $findings = array_values(array_unique(array_merge($rules['highPriority'], $rules['moderate'], $aiFindings)));
    $questions = array_values(array_unique(array_merge($rules['questions'], $aiQuestions)));

    if (empty($questions)) {
        $questions[] = $isBn
            ? 'আমার বর্তমান সব ওষুধ ও সাপ্লিমেন্টের ডোজ এবং সময়সূচী কি আমার সর্বশেষ রিপোর্টের সাথে সামঞ্জস্যপূর্ণ?'
            : 'Are all of my current doses, timings, and OTC supplements safe together?';
    }

    $summary = is_array($groqParsed) && !empty($groqParsed['summary'])
        ? (string) $groqParsed['summary']
        : ($isBn
            ? sprintf('আপনার %dটি সক্রিয় ওষুধ পর্যালোচনা করা হয়েছে।', count($meds))
            : sprintf('Reviewed %d active medications for interactions and label monitoring notes.', count($meds)));

    if (!empty($rules['highPriority']) && $finalState === 'high_priority_warning' && !str_contains(mb_strtolower($summary), 'high') && !str_contains(mb_strtolower($summary), 'critical') && !str_contains($summary, 'উচ্চ')) {
        $summary = ($isBn ? 'উচ্চ-ঝুঁকিপূর্ণ ওষুধের মিথস্ক্রিয়া শনাক্ত হয়েছে — ' : 'High-priority drug interaction flagged — ') . $summary;
    }

    http_response_code(200);
    echo json_encode([
        'safetyState'        => $finalState,
        'summary'            => $summary,
        'findings'           => $findings,
        'clinicianQuestions' => array_slice($questions, 0, 5),
        'provider'           => $groqParsed ? 'groq+rules' : 'rules',
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
} catch (Throwable $e) {
    jsonError('Medication verification temporarily unavailable.', 500);
}
