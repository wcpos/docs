const { collectMessages } = require('../build-app-messages');
const { sameMessage, quotedMessages, messagesForLocale } = require('../docs-translation/app-messages');

describe('quotedMessages', () => {
  const messages = { 'Your store changed this order.': {}, "This card can't be used": {} };

  it.each([
    ['It says **Your store changed this order.**', ['Your store changed this order.']],
    ['It says **“Your store changed this order”**.', ['Your store changed this order.']],
    ['"This card can’t be used" or “your  store changed this order”', Object.keys(messages)],
    ['Your store changed this order. This card can\'t be used.', []],
    ['**Note: your store changed this order.**', []],
  ])('finds messages that fill a bold or double-quoted span: %s', (source, expected) => {
    expect(quotedMessages(source, messages)).toEqual(expected);
  });
});

describe('sameMessage', () => {
  it.each([
    ['Dort steht **Karte abgelehnt.**', ['Karte abgelehnt.'], true],
    ['Dort steht **karte abgelehnt**', ['Karte abgelehnt.'], true],
    ['表示：**カードを使えません**', ['カードを使えません。'], true],
    ['**«L’article\u00a0“A” n’est\u202fplus en vente»**', ["L'article \"A\" n'est plus en vente"], true],
    ['**تم \u200fرفض\u200f البطاقة**', ['تم رفض البطاقة'], true],
    ['**Cafe\u0301 ferme\u0301**', ['Café fermé'], true],
    ['Dort steht **Zahlung abgelehnt**', ['Karte abgelehnt', 'Zahlung abgelehnt'], true],
    ['Dort steht **Karte wurde abgelehnt.**', ['Karte abgelehnt.', 'Zahlung abgelehnt'], false],
  ])('%s against %j: %s', (text, wanted, expected) => {
    expect(sameMessage(text, wanted)).toBe(expected);
  });
});

describe('messagesForLocale', () => {
  it('skips untranslated messages and glossary keys, and shares the texts of keys that read the same', () => {
    const messages = { 'Clear All Local Data': { de: ['B'] }, 'Clear all local data.': { de: ['A'], fr: ['F'] },
      'Open the cash drawer': { fr: ['F'] }, 'Print the last receipt': { de: ['C'] } };
    expect(messagesForLocale(messages, 'de', { de: { 'Print the last receipt.': 'D' } }))
      .toEqual({ 'Clear All Local Data': ['A', 'B'], 'Clear all local data.': ['A', 'B'] });
  });
});

describe('collectMessages', () => {
  it('keeps sorted messages of four words without placeholders, and every distinct translation', () => {
    const source = { a: 'Your store changed this', b: 'Three words only', c: 'You have {count} open orders', d: 'Charge %1$s to this card',
      e: 'Read <a>the full guide</a> first', f: 'A card was declined', g: 'Nobody translated this one' };
    const de = Object.fromEntries(Object.keys(source).map(key => [key, `${key} zwei`]));
    expect(JSON.stringify(collectMessages([
      { source, translations: { fr: { a: 'un' }, de: { ...de, g: '' } } },
      { source: { x: source.a }, translations: { de: { x: 'a eins' }, fr: { x: 'un' } } },
    ]))).toBe(JSON.stringify({ 'A card was declined': { de: ['f zwei'] }, 'Your store changed this': { de: ['a eins', 'a zwei'], fr: ['un'] } }));
  });
});
