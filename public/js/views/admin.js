import { $, el, showError } from '../dom.js';

const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const SUITS = ['♠', '♥', '♣', '♦'];

function populateCardOptions() {
    const select = $('#adminCardSelect');
    const options = [el('option', { attrs: { value: '' }, text: '系统随机' })];

    for (const rank of RANKS) {
        for (const suit of SUITS) {
            const card = { rank, suit, value: `${rank}${suit}` };
            options.push(el('option', { attrs: { value: JSON.stringify(card) }, text: card.value }));
        }
    }
    for (const rank of ['小王', '大王']) {
        const card = { rank, suit: 'JOKER', value: rank };
        options.push(el('option', { attrs: { value: JSON.stringify(card) }, text: rank }));
    }

    select.replaceChildren(...options);
}

export function initAdminView(callbacks) {
    populateCardOptions();

    $('#adminLoginBtn').addEventListener('click', () => callbacks.onLoginClick());
    $('#cancelAdminBtn').addEventListener('click', () => callbacks.onCancelLogin());
    $('#adminLogoutBtn').addEventListener('click', () => callbacks.onLogout());

    $('#confirmAdminBtn').addEventListener('click', () => {
        const password = $('#adminPassword').value.trim();
        if (!password) {
            showError('请输入密码');
            return;
        }
        callbacks.onConfirmLogin(password);
    });

    $('#adminPassword').addEventListener('keydown', (event) => {
        if (event.key === 'Enter') $('#confirmAdminBtn').click();
    });

    $('#setCardBtn').addEventListener('click', () => {
        const raw = $('#adminCardSelect').value;
        if (!raw) {
            callbacks.onSetCard(null);
            return;
        }
        try {
            callbacks.onSetCard(JSON.parse(raw));
        } catch (error) {
            showError('设置失败');
        }
    });

    $('#adminModal').addEventListener('click', (event) => {
        if (event.target === event.currentTarget) callbacks.onCancelLogin();
    });

    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && $('#adminModal').classList.contains('active')) {
            callbacks.onCancelLogin();
        }
    });
}

export function openAdminModal() {
    const modal = $('#adminModal');
    modal.classList.add('active');
    modal.setAttribute('aria-hidden', 'false');
    $('#adminPassword').focus();
}

export function closeAdminModal() {
    const modal = $('#adminModal');
    modal.classList.remove('active');
    modal.setAttribute('aria-hidden', 'true');
    $('#adminPassword').value = '';
}

export function setAdminUi(isAdmin) {
    $('#adminLoginBtn').style.display = isAdmin ? 'none' : 'block';
    $('#adminPanel').style.display = isAdmin ? 'flex' : 'none';
    $('#adminControlPanel').style.display = isAdmin ? 'block' : 'none';
}
