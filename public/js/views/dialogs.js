import { $, el } from '../dom.js';

let pendingResolve = null;
let previousFocus = null;
let activeValue = null;
let initialized = false;

function closeChoice(result) {
    if (!pendingResolve) return;

    const modal = $('#choiceModal');
    modal.classList.remove('active');
    modal.setAttribute('aria-hidden', 'true');
    $('#choiceOptions').replaceChildren();
    document.removeEventListener('keydown', onDocumentKeydown);

    const resolve = pendingResolve;
    pendingResolve = null;
    activeValue = null;

    if (previousFocus && typeof previousFocus.focus === 'function') previousFocus.focus();
    previousFocus = null;
    resolve(result);
}

function onDocumentKeydown(event) {
    if (event.key === 'Escape') closeChoice(null);
}

function setChecked(value) {
    activeValue = value;
    for (const option of $('#choiceOptions').querySelectorAll('.choice-option')) {
        option.setAttribute('aria-checked', option.dataset.value === String(value) ? 'true' : 'false');
    }
}

export function initChoiceDialogs() {
    if (initialized) return;
    initialized = true;

    $('#choiceCancelBtn').addEventListener('click', () => closeChoice(null));
    $('#choiceConfirmBtn').addEventListener('click', () => {
        if (activeValue !== null && activeValue !== undefined) closeChoice(activeValue);
    });
    $('#choiceModal').addEventListener('click', (event) => {
        if (event.target === event.currentTarget) closeChoice(null);
    });
}

/**
 * 打开单选弹窗，返回 Promise<选中的值 | null>。
 * 与旧版 prompt 等价：默认选中第一项（或 defaultValue），取消返回 null。
 */
export function openChoice({
    title,
    description = '',
    options,
    defaultValue,
    confirmLabel = '确认',
    cancelLabel = '取消',
}) {
    if (pendingResolve) closeChoice(null);

    const modal = $('#choiceModal');
    previousFocus = document.activeElement;

    $('#choiceTitle').textContent = title;
    $('#choiceDescription').textContent = description;
    $('#choiceConfirmBtn').textContent = confirmLabel;
    $('#choiceCancelBtn').textContent = cancelLabel;

    const container = $('#choiceOptions');
    container.replaceChildren();
    activeValue = null;

    const hasDefault = defaultValue !== undefined
        && options.some((option) => String(option.value) === String(defaultValue));
    const initialValue = hasDefault ? defaultValue : options[0]?.value;

    for (const option of options) {
        const button = el('button', {
            className: 'choice-option',
            attrs: { type: 'button', role: 'radio', 'aria-checked': 'false' },
        });
        button.dataset.value = String(option.value);
        button.append(
            el('span', { className: 'choice-option-label', text: option.label }),
            el('span', {
                className: 'choice-option-mark',
                text: '✓',
                attrs: { 'aria-hidden': 'true' },
            }),
        );
        button.addEventListener('click', () => setChecked(option.value));
        container.append(button);
    }

    setChecked(initialValue);
    modal.classList.add('active');
    modal.setAttribute('aria-hidden', 'false');
    document.addEventListener('keydown', onDocumentKeydown);

    const selected = container.querySelector('.choice-option[aria-checked="true"]')
        || container.querySelector('.choice-option');
    if (selected) selected.focus();

    return new Promise((resolve) => {
        pendingResolve = resolve;
    });
}
