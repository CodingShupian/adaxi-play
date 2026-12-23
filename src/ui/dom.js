/**
 * 通用 DOM 工具、Toast、弹窗与长按交互封装
 */

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function showToast(message, type = 'info', duration = 2200) {
  const root = document.getElementById('toast-root');
  if (!root) return;
  const el = document.createElement('div');
  el.className = `toast ${type === 'error' ? 'toast--error' : type === 'success' ? 'toast--success' : ''}`;
  el.textContent = message;
  root.appendChild(el);
  window.setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(-6px)';
    el.style.transition = 'opacity 0.2s ease, transform 0.2s ease';
    window.setTimeout(() => el.remove(), 220);
  }, duration);
}

let activeModalClose = null;

export function closeModal() {
  const root = document.getElementById('modal-root');
  if (!root) return;
  root.innerHTML = '';
  root.classList.remove('is-open');
  activeModalClose = null;
}

/**
 * 打开底部抽屉或居中弹窗
 */
export function openModal({ html, center = false, dismissible = true, onMount, onClose }) {
  const root = document.getElementById('modal-root');
  if (!root) return;

  if (activeModalClose) {
    activeModalClose();
  }

  root.classList.add('is-open');
  root.innerHTML = `
    <div class="modal-backdrop ${center ? 'modal-backdrop--center' : ''}" data-backdrop="true">
      <div class="modal-sheet" role="dialog" aria-modal="true">
        ${html}
      </div>
    </div>
  `;

  const backdrop = root.querySelector('[data-backdrop="true"]');
  const close = () => {
    closeModal();
    if (typeof onClose === 'function') onClose();
  };
  activeModalClose = close;

  if (dismissible && backdrop) {
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) close();
    });
  }

  if (typeof onMount === 'function') {
    onMount(root.querySelector('.modal-sheet'), close);
  }

  return close;
}

/**
 * 绑定「按住显示，松手立即隐藏」交互（兼容移动端触摸与桌面鼠标）
 */
export function bindHoldToReveal(triggerEl, targetBoxEl, onStart) {
  if (!triggerEl || !targetBoxEl) return;

  const start = (e) => {
    e.preventDefault();
    targetBoxEl.classList.add('is-holding');
    if (typeof onStart === 'function') onStart();
  };

  const end = () => {
    targetBoxEl.classList.remove('is-holding');
  };

  triggerEl.addEventListener('pointerdown', start);
  triggerEl.addEventListener('pointerup', end);
  triggerEl.addEventListener('pointerleave', end);
  triggerEl.addEventListener('pointercancel', end);
  triggerEl.addEventListener('contextmenu', (e) => e.preventDefault());
}
