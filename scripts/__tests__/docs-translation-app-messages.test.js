const { collectMessages } = require('../build-app-messages');
const { sameMessage, quotedMessages, withoutQuotedMessages, messagesForLocale } = require('../docs-translation/app-messages');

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

describe('withoutQuotedMessages', () => {
  it.each([
    ['It says "update  The WCPOS plugin".', 'It says .'],
    ['It says **“Update the WCPOS plugin.”** in WCPOS', 'It says in WCPOS'],
    ['Update the WCPOS plugin, or **WCPOS** fails', 'Update the WCPOS plugin, or **WCPOS** fails'],
  ])('takes out only the spans that quote a message: %s', (source, expected) => {
    expect(withoutQuotedMessages(source, ['Update the WCPOS plugin.']).replace(/\s+/g, ' ')).toBe(expected);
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
    ['Dort steht **Die Karte abgelehnt**', ['Karte abgelehnt'], false],
    ['Dort steht **Karte abgelehnt heute**', ['Karte abgelehnt'], false],
    ['**Preços inseridos com impostos**', ['Preços inseridos com imposto'], false],
    ['Ist die Karte abgelehnt, steht dort **Karte wurde abgelehnt**', ['Karte abgelehnt'], false],
    ['Ist die Karte abgelehnt, steht dort **Karte abgelehnt**', ['Karte abgelehnt'], true],
    ['Il affiche «\u00a0Carte refusée.\u202f»', ['Carte refusée'], true],
    ['Dort steht „Karte abgelehnt“', ['Karte abgelehnt'], true],
    ['「カードを使えません。」と表示されます', ['カードを使えません'], true],
    ['‘카드가 거부됨’이 표시됩니다', ['카드가 거부됨'], true],
    ['यहाँ **कार्ड अस्वीकृत।** लिखा है', ['कार्ड अस्वीकृत'], true],
    ['**L’ordre habituel de la grille**', ['Ordre habituel de la grille'], false],
    ['**L’article «\u00a0A\u00a0» est vendu**', ['L\'article "A" est vendu'], true],
    ['**L’article A est vendu**', ['L\'article "A" est vendu'], true],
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
