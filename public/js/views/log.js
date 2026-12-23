import { $, el } from '../dom.js';

/** 游戏日志：新消息始终插入顶部（与旧版一致），新一轮开始时清空。 */
export function createLogView() {
    const list = $('#messageList');

    return {
        addMessage(message, type = 'normal') {
            const item = el('div', {
                className: `message-item ${type}`,
                text: message,
            });

            if (list.firstChild) list.insertBefore(item, list.firstChild);
            else list.appendChild(item);

            list.scrollTop = 0;
        },

        clear() {
            list.replaceChildren();
        },
    };
}
