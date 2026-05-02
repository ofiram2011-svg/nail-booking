const nodemailer = require('nodemailer');

let transporter;

function getTransporter() {
  if (!transporter) {
    transporter = nodemailer.createTransporter({
      host:   process.env.SMTP_HOST || 'smtp.gmail.com',
      port:   parseInt(process.env.SMTP_PORT) || 587,
      secure: process.env.SMTP_SECURE === 'true',
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });
  }
  return transporter;
}

const BRAND = {
  name:    process.env.BUSINESS_NAME || 'סטודיו לציפורניים',
  phone:   process.env.BUSINESS_PHONE || '',
  address: process.env.BUSINESS_ADDRESS || '',
  color:   '#D4637A',
};

function baseLayout(content) {
  return `<!DOCTYPE html>
<html dir="rtl" lang="he">
<head>
<meta charset="UTF-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<style>
  body{margin:0;padding:0;background:#f5f5f5;font-family:Arial,sans-serif;direction:rtl;}
  .wrap{max-width:560px;margin:30px auto;background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,.09);}
  .hdr{background:linear-gradient(135deg,#D4637A,#F4B8C8);padding:32px 28px;text-align:center;color:#fff;}
  .hdr h1{margin:0;font-size:22px;}
  .hdr p{margin:6px 0 0;opacity:.85;font-size:14px;}
  .body{padding:28px;}
  .box{background:#FDF0F4;border-radius:12px;padding:18px 20px;margin:18px 0;border-right:4px solid #D4637A;}
  .row{display:flex;justify-content:space-between;margin:6px 0;font-size:14px;}
  .row span:first-child{color:#888;}
  .row span:last-child{font-weight:600;color:#2C2C2C;}
  .btn{display:inline-block;background:linear-gradient(135deg,#D4637A,#F4B8C8);color:#fff;text-decoration:none;padding:13px 28px;border-radius:50px;font-weight:700;font-size:15px;margin:10px 0;}
  .btn-ghost{background:transparent;border:2px solid #D4637A;color:#D4637A;}
  .footer{background:#f9f0f3;padding:18px;text-align:center;font-size:12px;color:#aaa;}
  .footer a{color:#D4637A;text-decoration:none;}
  hr{border:none;border-top:1px solid #f0e0e8;margin:20px 0;}
</style>
</head>
<body>
<div class="wrap">
  <div class="hdr">
    <h1>✦ ${BRAND.name}</h1>
    <p>מניקור מקצועי ועיצובים ייחודיים</p>
  </div>
  <div class="body">${content}</div>
  <div class="footer">
    ${BRAND.address ? `📍 ${BRAND.address}` : ''}
    ${BRAND.phone   ? ` &nbsp;|&nbsp; 📞 ${BRAND.phone}` : ''}
    <br/>
    <small>© ${new Date().getFullYear()} ${BRAND.name}</small>
  </div>
</div>
</body>
</html>`;
}

async function sendConfirmation(appointment, service) {
  if (!process.env.SMTP_USER) return;

  const manageUrl = `${process.env.BASE_URL}/api/appointments/${appointment.manage_token}/view`;
  const cancelUrl = `${process.env.BASE_URL}/api/appointments/${appointment.manage_token}/cancel-page`;

  const html = baseLayout(`
    <h2 style="color:#D4637A;margin-top:0;">✅ התור אושר!</h2>
    <p>שלום ${appointment.client_name},</p>
    <p>התור שלך נקבע בהצלחה. מצפים לראות אותך!</p>
    <div class="box">
      <div class="row"><span>שירות</span><span>${service.name}</span></div>
      <div class="row"><span>תאריך</span><span>${formatHebrewDate(appointment.date)}</span></div>
      <div class="row"><span>שעה</span><span>${appointment.start_time} – ${appointment.end_time}</span></div>
      <div class="row"><span>מחיר</span><span>₪${service.price}</span></div>
    </div>
    <p style="text-align:center;">
      <a href="${cancelUrl}" class="btn btn-ghost" style="font-size:13px;padding:10px 22px;">
        ביטול או שינוי תור
      </a>
    </p>
    <hr/>
    <p style="font-size:13px;color:#888;">
      לשאלות ניתן ליצור קשר בטלפון ${BRAND.phone || '—'} או להשיב למייל זה.
    </p>
  `);

  await getTransporter().sendMail({
    from:    process.env.EMAIL_FROM || process.env.SMTP_USER,
    to:      `${appointment.client_name} <${appointment.client_email}>`,
    subject: `✅ אישור תור – ${service.name} | ${BRAND.name}`,
    html,
  });
}

async function sendCancellationConfirmation(appointment, service) {
  if (!process.env.SMTP_USER) return;

  const html = baseLayout(`
    <h2 style="color:#888;margin-top:0;">❌ התור בוטל</h2>
    <p>שלום ${appointment.client_name},</p>
    <p>התור שלך בוטל בהצלחה.</p>
    <div class="box">
      <div class="row"><span>שירות</span><span>${service.name}</span></div>
      <div class="row"><span>תאריך</span><span>${formatHebrewDate(appointment.date)}</span></div>
      <div class="row"><span>שעה</span><span>${appointment.start_time}</span></div>
    </div>
    <p>רוצה לקבוע תור חדש? נשמח לראותך!</p>
    <p style="text-align:center;">
      <a href="${process.env.BASE_URL}" class="btn">קביעת תור חדש</a>
    </p>
  `);

  await getTransporter().sendMail({
    from:    process.env.EMAIL_FROM || process.env.SMTP_USER,
    to:      `${appointment.client_name} <${appointment.client_email}>`,
    subject: `ביטול תור – ${service.name} | ${BRAND.name}`,
    html,
  });
}

async function sendAdminNotification(appointment, service) {
  if (!process.env.SMTP_USER) return;

  const html = baseLayout(`
    <h2 style="margin-top:0;">📬 תור חדש נקבע</h2>
    <div class="box">
      <div class="row"><span>לקוחה</span><span>${appointment.client_name}</span></div>
      <div class="row"><span>טלפון</span><span>${appointment.client_phone}</span></div>
      <div class="row"><span>אימייל</span><span>${appointment.client_email}</span></div>
      <div class="row"><span>שירות</span><span>${service.name}</span></div>
      <div class="row"><span>תאריך</span><span>${formatHebrewDate(appointment.date)}</span></div>
      <div class="row"><span>שעה</span><span>${appointment.start_time} – ${appointment.end_time}</span></div>
      ${appointment.notes ? `<div class="row"><span>הערות</span><span>${appointment.notes}</span></div>` : ''}
    </div>
  `);

  await getTransporter().sendMail({
    from:    process.env.EMAIL_FROM || process.env.SMTP_USER,
    to:      process.env.SMTP_USER,
    subject: `📅 תור חדש: ${appointment.client_name} – ${formatHebrewDate(appointment.date)} ${appointment.start_time}`,
    html,
  });
}

function formatHebrewDate(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString('he-IL', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
}

module.exports = { sendConfirmation, sendCancellationConfirmation, sendAdminNotification };
