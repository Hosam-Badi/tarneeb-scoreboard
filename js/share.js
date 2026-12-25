/* يرسم صورة نتيجة المباراة لمشاركتها. يعمل داخل المتصفح فقط، ولا يرسل أي بيانات. */
(function () {
  'use strict';

  const WIDTH = 1080;
  const HEIGHT = 1350;
  const FONT = '"Baloo Bhaijaan 2", "Segoe UI", Tahoma, sans-serif';
  const RED = '#d0203d';
  const INK = '#3b0c17';
  const PLAYER_COLORS = ['#1f6fb2', '#7b2d8e', '#b4540a', '#0b7a75'];

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = reject;
      image.src = src;
    });
  }

  function roundedBox(ctx, x, y, width, height, radius) {
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + width, y, x + width, y + height, radius);
    ctx.arcTo(x + width, y + height, x, y + height, radius);
    ctx.arcTo(x, y + height, x, y, radius);
    ctx.arcTo(x, y, x + width, y, radius);
    ctx.closePath();
  }

  /** يصغّر الخط حتى يتسع النص، ثم يقصه من نهايته إذا بقي أطول من المساحة. */
  function fitText(ctx, text, weight, size, minSize, maxWidth) {
    let current = size;
    const setFont = () => { ctx.font = `${weight} ${current}px ${FONT}`; };
    setFont();
    while (ctx.measureText(text).width > maxWidth && current > minSize) {
      current -= 2;
      setFont();
    }
    if (ctx.measureText(text).width <= maxWidth) return text;
    const letters = [...text];
    while (letters.length > 1 && ctx.measureText(`${letters.join('')}…`).width > maxWidth) letters.pop();
    return `${letters.join('')}…`;
  }

  const isolate = (text) => `\u2068${text}\u2069`;

  /**
   * result: { winner, summary, date, rows: [{ player, rank, name, letter, total, isWinner }] }
   * يرجع ملف PNG.
   */
  async function create(result) {
    const sample = `طرنيب${result.rows.map((row) => row.name).join('')}Aa0`;
    await Promise.all([500, 700, 800].map((weight) => document.fonts.load(`${weight} 48px ${FONT}`, sample)));
    const [logo, leaves, word] = await Promise.all(
      ['img/logo-on-red.svg', 'leaves.svg', 'img/word-on-red.svg'].map(loadImage),
    );

    const canvas = document.createElement('canvas');
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    const ctx = canvas.getContext('2d');
    ctx.direction = 'rtl';
    ctx.textBaseline = 'middle';

    // الخلفية: أحمر الفراولة ببذورها وأوراقها
    ctx.fillStyle = RED;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    ctx.fillStyle = 'rgba(255, 217, 120, .3)';
    for (let row = 0; row * 64 < HEIGHT; row += 1) {
      for (let x = row % 2 ? 84 : 28; x < WIDTH; x += 112) {
        const y = row * 64 + 32;
        // لا بذور خلف العنوان والجدول والكلمة، حتى تبقى واضحة.
        const behindTitle = y > 170 && y < 640 && x > 120 && x < 960;
        const behindTable = y > 630 && y < 1158 && x > 70 && x < 1010;
        const behindWord = y >= 1158 && x > 380 && x < 700;
        if (behindTitle || behindTable || behindWord) continue;
        ctx.beginPath();
        ctx.ellipse(x, y, 4.4, 7.2, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    for (let x = 0; x < WIDTH; x += 154.3) ctx.drawImage(leaves, x, 0, 154.8, 137);

    ctx.drawImage(logo, 540 - 85, 176, 170, 209.5);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    const title = fitText(ctx, `فاز ${isolate(result.winner)}`, 800, 128, 72, 960);
    ctx.fillText(title, 540, 480);
    ctx.font = `500 46px ${FONT}`;
    ctx.fillText(result.summary, 540, 582);

    // جدول الترتيب
    const left = 90;
    const width = WIDTH - left * 2;
    const rowHeight = 122;
    const top = 650;
    ctx.fillStyle = '#ffffff';
    roundedBox(ctx, left, top, width, rowHeight * 4, 40);
    ctx.fill();
    ctx.save();
    ctx.clip();
    result.rows.forEach((row, i) => {
      const middle = top + rowHeight * i + rowHeight / 2;
      if (row.isWinner) {
        ctx.fillStyle = '#ffe9a8';
        ctx.fillRect(left, top + rowHeight * i, width, rowHeight);
      } else if (i > 0) {
        ctx.fillStyle = '#efd3d1';
        ctx.fillRect(left + 36, top + rowHeight * i, width - 72, 2);
      }
      const right = left + width - 40;
      ctx.textAlign = 'right';
      ctx.fillStyle = '#84505a';
      ctx.font = `700 44px ${FONT}`;
      ctx.fillText(String(row.rank), right, middle + 4);

      ctx.fillStyle = PLAYER_COLORS[row.player];
      ctx.beginPath();
      ctx.arc(right - 92, middle, 37, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.font = `700 42px ${FONT}`;
      ctx.fillText(row.letter, right - 92, middle + 3);

      ctx.fillStyle = INK;
      ctx.textAlign = 'right';
      const name = fitText(ctx, row.name, 700, 54, 38, width - 390);
      ctx.fillText(isolate(name), right - 152, middle + 4);

      ctx.textAlign = 'left';
      ctx.font = `800 76px ${FONT}`;
      ctx.fillText(String(row.total), left + 44, middle + 6);
    });
    ctx.restore();

    ctx.drawImage(word, 540 - 110, 1172, 220, 84.6);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.font = `500 34px ${FONT}`;
    ctx.fillText(result.date, 540, 1294);

    return new Promise((resolve, reject) => {
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('no image'))), 'image/png');
    });
  }

  window.ResultImage = { create };
})();
