function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function redactPII(text, profile = {}) {
  if (!text || typeof text !== 'string') {
    return {
      sanitizedText: '',
      redactionCount: 0,
      categories: [],
    };
  }

  let sanitized = text;
  let count = 0;
  const categories = new Set();

  const applyMask = (regex, token, categoryLabel) => {
    sanitized = sanitized.replace(regex, () => {
      count += 1;
      categories.add(categoryLabel);
      return token;
    });
  };

  // Email addresses
  applyMask(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[REDACTED_EMAIL]', 'Email address');

  // National ID / SSN / MRN & DOB patterns (before phone regex to prevent overlap)
  applyMask(/\b\d{3}-\d{2}-\d{4}\b/g, '[REDACTED_ID]', 'Government / National ID');
  applyMask(/\b(?:MRN|NID|ID)[:\s#-]*\d{5,14}\b/gi, '[REDACTED_RECORD_ID]', 'Medical / National ID');
  applyMask(/\b(?:DOB|Born)[:\s]*\d{1,4}[-/]\d{1,2}[-/]\d{2,4}\b/gi, '[REDACTED_DOB]', 'Date of birth');

  // Phone numbers (international or local)
  applyMask(/(\+?\d{1,3}[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3,4}[\s.-]?\d{4}/g, '[REDACTED_PHONE]', 'Phone number');

  // Patient name & emergency contact from profile (longest-first so shared surnames don't break full-name matches)
  const sensitiveNames = [];
  if (profile.displayName) {
    sensitiveNames.push(profile.displayName);
    for (const part of profile.displayName.split(/\s+/)) {
      if (part.length >= 3) sensitiveNames.push(part);
    }
  }
  if (profile.emergencyContactName) {
    sensitiveNames.push(profile.emergencyContactName);
    for (const part of profile.emergencyContactName.split(/\s+/)) {
      if (part.length >= 3) sensitiveNames.push(part);
    }
  }

  const uniqueNames = Array.from(new Set(sensitiveNames.map((n) => n.trim()).filter((n) => n.length >= 2)))
    .sort((a, b) => b.length - a.length);

  for (const trimmed of uniqueNames) {
    const isAscii = /^[\x00-\x7F]+$/.test(trimmed);
    const regex = isAscii
      ? new RegExp(`\\b${escapeRegExp(trimmed)}\\b`, 'gi')
      : new RegExp(escapeRegExp(trimmed), 'giu');
    applyMask(regex, '[REDACTED_NAME]', 'Personal name');
  }

  // Street addresses (simple heuristic)
  applyMask(
    /\b\d{1,5}\s+[A-Za-z0-9.\s]{2,28}\s(?:Street|St|Avenue|Ave|Road|Rd|Boulevard|Blvd|Lane|Ln|Drive|Dr)\b/gi,
    '[REDACTED_ADDRESS]',
    'Street address'
  );

  return {
    sanitizedText: sanitized,
    redactionCount: count,
    categories: Array.from(categories),
  };
}
