export const $ = (selector, root = document) => root.querySelector(selector);

/**
 * 轻量 DOM 构造器：
 * el('button', { className: 'btn', attrs: { type: 'button' } }, ['文字'])
 */
export function el(tag, props = {}, children = []) {
    const node = document.createElement(tag);
    if (props.className) node.className = props.className;
    if (Object.hasOwn(props, 'text')) node.textContent = String(props.text);
    if (props.title) node.title = props.title;
    if (props.attrs) {
        for (const [name, value] of Object.entries(props.attrs)) {
            if (value === null || value === undefined || value === false) continue;
            node.setAttribute(name, value === true ? '' : String(value));
        }
    }
    const list = Array.isArray(children) ? children : [children];
    for (const child of list) {
        if (child === null || child === undefined || child === false) continue;
        node.append(child);
    }
    return node;
}

let toastTimer = null;

/** 全局错误提示（登录页与游戏页共用），3 秒后自动消失。 */
export function showError(message) {
    const toast = $('#toast');
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
        toast.classList.remove('show');
    }, 3000);
}
