(function () {
  var form = document.getElementById('sf');
  if (!form) return;
  form.onsubmit = function (e) {
    e.preventDefault();
    var row = {
      at: new Date().toISOString(),
      name: document.getElementById('sn').value,
      contact: document.getElementById('sc').value,
      message: document.getElementById('sm').value
    };
    var all = JSON.parse(localStorage.getItem('fg_support_intake') || '[]');
    all.push(row);
    localStorage.setItem('fg_support_intake', JSON.stringify(all));
    var b = window.FG_BRAND || {};
    location.href = 'mailto:' + (b.supportEmail || 'dispatch@freightgreatz.com') +
      '?subject=' + encodeURIComponent('Support request') +
      '&body=' + encodeURIComponent(row.name + '\n' + row.contact + '\n\n' + row.message);
    document.getElementById('sout').textContent = 'Saved on this device. Your mail app should open next.';
  };
})();
