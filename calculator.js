'use strict';

const dollars = new Intl.NumberFormat('en-US', {style:'currency', currency:'USD', maximumFractionDigits:0});
const calculator = select('.calc');
function calculate() {
  const first = 9600;
  const later = 2800;
  const unpaid = select('#unpaid').valueAsNumber;
  const refunds = select('#refunds').valueAsNumber;
  const total = first + later;
  const net = total - unpaid - refunds;
  for (const [key, value] of Object.entries({unpaid, refunds})) {
    select('#' + key + '-out').value = dollars.format(value);
    select('#' + key).setAttribute('aria-valuetext', dollars.format(value));
  }
  select('#net').value = dollars.format(net);
  return [first, later, total, unpaid, refunds, net];
}
calculator.addEventListener('input', calculate);
calculator.addEventListener('reset', () => requestAnimationFrame(calculate));
calculate();
select('#download').addEventListener('click', () => {
  const header = 'Dataset,First invoices,Follow-on invoices,Total invoiced,Unpaid,Refunds,Net collected';
  const file = new Blob([header, '\r\nSample USD,', calculate().join(','), '\r\n'], {type:'text/csv;charset=utf-8'});
  const download = document.createElement('a');
  download.href = URL.createObjectURL(file);
  download.download = 'game-trail-labs-revenue-sample.csv';
  document.body.appendChild(download);
  download.click();
  download.remove();
  setTimeout(() => URL.revokeObjectURL(download.href), 10000);
});

