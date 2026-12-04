export function createBookSummary(index, book, formatLabel, colorLabel) {
  const item = document.createElement('li');
  const number = document.createElement('span');
  const swatch = document.createElement('span');
  const format = document.createElement('span');
  const color = document.createElement('span');

  number.className = 'combination-book-number';
  number.textContent = `Book ${index + 1}`;
  swatch.className = 'mini-sheet';
  swatch.dataset.format = book.type;
  swatch.dataset.color = book.color;
  swatch.setAttribute('aria-hidden', 'true');
  format.className = 'combination-book-format';
  format.textContent = formatLabel;
  color.className = 'combination-book-color';
  color.textContent = colorLabel;
  item.append(number, swatch, format, color);
  return item;
}
