'use strict';

/* =========================================================
   «Старый Дуб» — логика сайта
   1) фильтры и живой поиск по каталогу
   2) корзина: добавить / изменить количество / удалить
   3) таблица: выделение строки, «Показан / Скрыт», сумма
   4) окно «Оформление заказа» и проверка формы
   ========================================================= */

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

const MAX_QTY = 10;

/* ---------- Вспомогательные функции ---------- */

// 54900 -> «54 900 ₽»
function money(value) {
  return value.toLocaleString('ru-RU') + '\u00A0₽';
}

// Правильное склонение: 1 товар, 2 товара, 5 товаров
function plural(n, one, few, many) {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) {
    return one;
  } else if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return few;
  } else {
    return many;
  }
}

/* ---------- Элементы страницы ---------- */

const cards = $$('.card');
const catalogEmpty = $('#catalog-empty');
const searchInput = $('#search');
const filtersBox = $('#filters');

const cartList = $('#cart-list');
const cartEmpty = $('#cart-empty');
const cartCount = $('#cart-count');
const summaryCount = $('#summary-count');
const summaryTotal = $('#summary-total');
const checkoutBtn = $('#checkout');
const clearBtn = $('#clear-cart');

const tableBody = $('#table-body');
const tableSum = $('#table-sum');

const modal = $('#order-modal');
const orderCount = $('#order-count');
const orderTotal = $('#order-total');
const form = $('#order-form');
const submitBtn = $('#submit-btn');
const statusBox = $('#form-status');

/* =========================================================
   1. ФИЛЬТРЫ И ПОИСК
   ========================================================= */

const filterState = { category: 'all', query: '' };

// Карточка видна, если подходит под категорию, поиск
// и не скрыта кнопкой в таблице
function applyFilters() {
  let visible = 0;

  cards.forEach((card) => {
    const matchCategory = filterState.category === 'all' || card.dataset.category === filterState.category;
    const matchQuery = card.dataset.name.toLowerCase().includes(filterState.query);
    const shownInTable = !card.classList.contains('is-off');
    const show = matchCategory && matchQuery && shownInTable;

    card.classList.toggle('is-hidden', !show);
    if (show) {
      visible++;
    }
  });

  catalogEmpty.classList.toggle('is-hidden', visible > 0);
}

filtersBox.addEventListener('click', (event) => {
  const button = event.target.closest('[data-filter]');
  if (!button) {
    return;
  }

  $$('[data-filter]', filtersBox).forEach((item) => {
    const active = item === button;
    item.classList.toggle('is-active', active);
    item.setAttribute('aria-pressed', String(active));
  });

  filterState.category = button.dataset.filter;
  applyFilters();
});

searchInput.addEventListener('input', () => {
  filterState.query = searchInput.value.trim().toLowerCase();
  applyFilters();
});

/* =========================================================
   2. КОРЗИНА
   ========================================================= */

// id товара -> { name, category, unit, qty, ...ссылки на элементы строки }
const cart = new Map();

function makeButton(className, text, action, label) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = className;
  button.textContent = text;
  button.dataset.action = action;
  button.setAttribute('aria-label', label);
  return button;
}

// Создаёт строку корзины через createElement
function createCartRow(id, item) {
  const row = document.createElement('li');
  row.className = 'cart-item';
  row.dataset.id = id;

  const info = document.createElement('div');
  info.className = 'cart-item__info';
  const name = document.createElement('span');
  name.className = 'cart-item__name';
  name.textContent = item.name;
  const category = document.createElement('span');
  category.className = 'cart-item__cat';
  category.textContent = item.category;
  info.append(name, category);

  const qtyBox = document.createElement('div');
  qtyBox.className = 'qty';
  const minus = makeButton('qty__btn', '–', 'dec', 'Уменьшить количество: ' + item.name);
  const value = document.createElement('span');
  value.className = 'qty__value';
  const plus = makeButton('qty__btn', '+', 'inc', 'Увеличить количество: ' + item.name);
  qtyBox.append(minus, value, plus);

  const price = document.createElement('span');
  price.className = 'cart-item__price';

  const remove = makeButton('cart-item__remove', '✕', 'remove', 'Удалить из корзины: ' + item.name);

  row.append(info, qtyBox, price, remove);
  Object.assign(item, { row, valueEl: value, priceEl: price, minus, plus });
  return row;
}

function refreshRow(item) {
  item.valueEl.textContent = item.qty;
  item.priceEl.textContent = money(item.unit * item.qty);
  item.minus.disabled = item.qty <= 1;
  item.plus.disabled = item.qty >= MAX_QTY;
}

function updateTotals() {
  let count = 0;
  let total = 0;
  cart.forEach((item) => {
    count += item.qty;
    total += item.qty * item.unit;
  });

  cartCount.textContent = count;
  summaryCount.textContent = count;
  summaryTotal.textContent = money(total);
  orderCount.textContent = count + ' ' + plural(count, 'товар', 'товара', 'товаров');
  orderTotal.textContent = money(total);

  cartEmpty.classList.toggle('is-hidden', cart.size > 0);
  checkoutBtn.disabled = cart.size === 0;
  clearBtn.disabled = cart.size === 0;
}

function addToCart(card) {
  const id = card.dataset.id;
  let item = cart.get(id);

  if (item) {
    if (item.qty < MAX_QTY) {
      item.qty++;
    }
  } else {
    item = {
      name: card.dataset.name,
      category: $('.card__cat', card).textContent,
      unit: Number(card.dataset.price),
      qty: 1
    };
    cartList.append(createCartRow(id, item));
    cart.set(id, item);
  }

  refreshRow(item);
  updateTotals();
}

function clearCart() {
  cart.forEach((item) => item.row.remove());
  cart.clear();
  updateTotals();
}

// Кнопка «В корзину» в карточке
$('#catalog-list').addEventListener('click', (event) => {
  const button = event.target.closest('[data-add]');
  if (button) {
    addToCart(button.closest('.card'));
  }
});

// Кнопки внутри строки корзины: минус, плюс, удалить
cartList.addEventListener('click', (event) => {
  const button = event.target.closest('[data-action]');
  if (!button) {
    return;
  }

  const row = button.closest('.cart-item');
  const item = cart.get(row.dataset.id);
  const action = button.dataset.action;

  if (action === 'remove') {
    cart.delete(row.dataset.id);
    row.remove();
  } else if (action === 'inc' && item.qty < MAX_QTY) {
    item.qty++;
    refreshRow(item);
  } else if (action === 'dec' && item.qty > 1) {
    item.qty--;
    refreshRow(item);
  }

  updateTotals();
});

clearBtn.addEventListener('click', clearCart);

/* =========================================================
   3. ТАБЛИЦА
   ========================================================= */

function updateTableSum() {
  let sum = 0;
  $$('tr[data-id]', tableBody).forEach((row) => {
    if (!row.classList.contains('is-off')) {
      sum += Number(row.dataset.price);
    }
  });
  tableSum.textContent = money(sum);
}

function selectRow(row) {
  $$('tr.is-selected', tableBody).forEach((item) => item.classList.remove('is-selected'));
  row.classList.add('is-selected');
}

tableBody.addEventListener('click', (event) => {
  const row = event.target.closest('tr[data-id]');
  if (!row) {
    return;
  }

  const toggle = event.target.closest('[data-toggle]');
  if (toggle) {
    // «Показан / Скрыт»: убирает товар из каталога
    const off = row.classList.toggle('is-off');
    toggle.classList.toggle('is-off', off);
    toggle.textContent = off ? 'Скрыт' : 'Показан';

    const card = $('.card[data-id="' + row.dataset.id + '"]');
    if (card) {
      card.classList.toggle('is-off', off);
    }
    updateTableSum();
    applyFilters();
  } else {
    selectRow(row);
  }
});

// Выделение строки с клавиатуры (Enter или пробел)
tableBody.addEventListener('keydown', (event) => {
  const isSelectKey = event.key === 'Enter' || event.key === ' ';
  const row = event.target.closest('tr[data-id]');
  if (isSelectKey && row && event.target === row) {
    event.preventDefault();
    selectRow(row);
  }
});

/* =========================================================
   4. ОКНО «ОФОРМЛЕНИЕ ЗАКАЗА» И ФОРМА
   ========================================================= */

let lastOpener = null;

function openModal() {
  lastOpener = document.activeElement;
  statusBox.classList.add('is-hidden');
  modal.classList.remove('is-hidden');
  document.body.classList.add('no-scroll');
  $('#f-name').focus();
}

function closeModal() {
  modal.classList.add('is-hidden');
  document.body.classList.remove('no-scroll');
  if (lastOpener) {
    lastOpener.focus();
  }
}

$$('[data-open-order]').forEach((button) => button.addEventListener('click', openModal));
$('#modal-close').addEventListener('click', closeModal);
$('#cancel-btn').addEventListener('click', closeModal);

// Клик по тёмному фону закрывает окно
modal.addEventListener('click', (event) => {
  if (event.target === modal) {
    closeModal();
  }
});

// Esc закрывает окно
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !modal.classList.contains('is-hidden')) {
    closeModal();
  }
});

/* ---------- Проверка полей ---------- */

const fields = {};
$$('[data-field]', form).forEach((element) => {
  fields[element.dataset.field] = element;
});

// Каждое правило возвращает текст ошибки или пустую строку, если всё верно
const rules = {
  name: (value) => (value.trim().length >= 2 ? '' : 'Введите имя (минимум 2 буквы)'),
  email: (value) => (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim()) ? '' : 'Введите корректный email'),
  floor: (value) => {
    const number = Number(value);
    return value !== '' && Number.isInteger(number) && number >= 1 && number <= 30
      ? ''
      : 'Укажите этаж от 1 до 30';
  },
  city: (value) => (value !== '' ? '' : 'Выберите город'),
  agree: (checked) => (checked ? '' : 'Нужно согласие на обработку данных')
};

// Поля, с которыми пользователь уже работал (ошибки показываем только у них)
const touched = new Set();

function validateField(key, showMessage) {
  const element = fields[key];
  const value = element.type === 'checkbox' ? element.checked : element.value;
  const message = rules[key](value);

  if (showMessage) {
    const errorBox = $('#err-' + key);
    errorBox.textContent = message;
    errorBox.classList.toggle('is-hidden', message === '');
    element.classList.toggle('is-invalid', message !== '');
    element.setAttribute('aria-invalid', String(message !== ''));
  }
  return message === '';
}

// Кнопка «Отправить» доступна, только когда все поля верны
function checkForm() {
  const allValid = Object.keys(rules).every((key) => validateField(key, touched.has(key)));
  submitBtn.disabled = !allValid;
  return allValid;
}

function resetErrors() {
  Object.keys(rules).forEach((key) => {
    $('#err-' + key).classList.add('is-hidden');
    fields[key].classList.remove('is-invalid');
    fields[key].removeAttribute('aria-invalid');
  });
}

function showStatus(message, isSuccess) {
  statusBox.textContent = message;
  statusBox.classList.remove('is-hidden');
  statusBox.classList.toggle('is-success', isSuccess);
  statusBox.classList.toggle('is-error', !isSuccess);
}

function onFieldChange(event) {
  const key = event.target.dataset.field;
  if (key) {
    touched.add(key);
    validateField(key, true);
  }
  statusBox.classList.add('is-hidden');
  checkForm();
}

form.addEventListener('input', onFieldChange);
form.addEventListener('change', onFieldChange);

form.addEventListener('submit', (event) => {
  event.preventDefault();

  Object.keys(rules).forEach((key) => touched.add(key));
  const allValid = checkForm();

  if (!allValid) {
    showStatus('Проверьте форму: некоторые поля заполнены неверно.', false);
  } else if (cart.size === 0) {
    showStatus('Корзина пуста. Добавьте товары перед оформлением заказа.', false);
  } else {
    const total = summaryTotal.textContent;
    const name = fields.name.value.trim();
    const email = fields.email.value.trim();

    showStatus('Спасибо, ' + name + '! Заказ на сумму ' + total + ' оформлен. Подтверждение придёт на ' + email + '.', true);
    clearCart();
    form.reset();
    touched.clear();
    resetErrors();
    checkForm();
  }
});

/* ---------- Начальное состояние ---------- */
applyFilters();
updateTotals();
updateTableSum();
checkForm();
