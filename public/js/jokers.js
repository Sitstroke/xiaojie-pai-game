/** 大小王共用同一张复古弄臣插画：小王用墨色，大王用朱红。 */

export function isJoker(card) {
    return card?.suit === 'JOKER';
}

export function jokerToneClass(card) {
    return card?.rank === '大王' ? 'is-red' : 'is-black';
}

export function jokerAsset(card) {
    return card?.rank === '大王'
        ? '/assets/jokers/joker-red.png'
        : '/assets/jokers/joker-black.png';
}

export function createJokerImage(card, className) {
    const img = document.createElement('img');
    img.className = className;
    img.src = jokerAsset(card);
    img.alt = '';
    img.draggable = false;
    return img;
}
