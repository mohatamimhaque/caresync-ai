const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

export function formatNumberLocale(num, lang = 'en') {
  if (num === null || num === undefined || Number.isNaN(Number(num))) {
    return lang === 'bn' ? 'তথ্য নেই' : 'Unavailable';
  }
  const str = String(num);
  if (lang !== 'bn') return str;
  return str.replace(/\d/g, (d) => BN_DIGITS[Number(d)]);
}

export function formatBloodPressure(systolic, diastolic, lang = 'en') {
  if (!systolic || !diastolic) {
    return lang === 'bn' ? 'তথ্য নেই' : 'Not recorded';
  }
  const sys = formatNumberLocale(systolic, lang);
  const dia = formatNumberLocale(diastolic, lang);
  return `${sys}/${dia}`;
}

export function formatHeartRate(bpm, lang = 'en') {
  if (!bpm && bpm !== 0) {
    return lang === 'bn' ? 'তথ্য নেই' : 'Not recorded';
  }
  return formatNumberLocale(bpm, lang);
}

export function formatPercentage(pct, lang = 'en') {
  if (pct === null || pct === undefined || Number.isNaN(Number(pct))) {
    return lang === 'bn' ? 'তথ্য নেই' : 'Unavailable';
  }
  return `${formatNumberLocale(pct, lang)}%`;
}

export function getFreshnessLabel(dateStr, lang = 'en') {
  if (!dateStr) {
    return {
      status: 'unknown',
      label: lang === 'bn' ? 'সময় অজানা' : 'Unknown timestamp',
    };
  }
  const parsed = new Date(dateStr.replace(' ', 'T'));
  if (Number.isNaN(parsed.getTime())) {
    return {
      status: 'recent',
      label: dateStr,
    };
  }
  const diffDays = Math.floor((Date.now() - parsed.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays <= 2) {
    return {
      status: 'recent',
      label: lang === 'bn' ? `${dateStr} · সাম্প্রতিক` : `${dateStr} · Recent`,
    };
  }
  return {
    status: 'stale',
    label: lang === 'bn' ? `${dateStr} · পূর্বের তথ্য` : `${dateStr} · Older reading`,
  };
}
