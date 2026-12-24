function boldLabels(text) {
  const labels = new Set();
  for (const match of text.matchAll(/\*\*([^*\n]+?)\*\*/g)) {
    const label = match[1].trim();
    if (/[A-Za-z]/.test(label)) labels.add(label);
  }
  return [...labels];
}

function translatedPageLabels(pairs) {
  const labels = new Map();
  for (const [source, translation] of pairs) {
    for (const label of boldLabels(source)) {
      if (translation.includes(`**${label}**`)) continue;
      const previous = labels.get(label);
      if (!previous || source.length < previous.source.length) labels.set(label, { source, translation });
    }
  }
  return labels;
}

module.exports = { boldLabels, translatedPageLabels };
