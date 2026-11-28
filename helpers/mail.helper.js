const nodemailer = require('nodemailer');

const hasSmtpConfig = () => {
  return Boolean(
    process.env.SMTP_USER &&
      process.env.SMTP_PASS &&
      process.env.NODE_ENV !== 'test'
  );
};

const createTransporter = () => {
  const host = process.env.SMTP_HOST || 'smtp.gmail.com';
  const port = Number(process.env.SMTP_PORT) || 587;
  const secure = port === 465;

  return nodemailer.createTransport({
    host,
    port,
    secure,
    auth: {
      user: process.env.SMTP_USER.trim(),
      pass: String(process.env.SMTP_PASS).replace(/\s+/g, '')
    }
  });
};

/**
 * Gửi email chứa mã OTP đặt lại mật khẩu.
 * Nếu chưa cấu hình SMTP (môi trường dev/test), trả về mode 'dev-preview' kèm devOtp.
 */
const sendOtpEmail = async ({ to, fullName, otp, expiresInMinutes = 5 }) => {
  if (!hasSmtpConfig()) {
    if (process.env.NODE_ENV !== 'test') {
      console.info(
        `[TroNest Mail Preview] OTP khôi phục mật khẩu cho ${to}: ${otp} (hiệu lực ${expiresInMinutes} phút)`
      );
    }
    return {
      delivered: false,
      mode: 'dev-preview',
      devOtp: otp
    };
  }

  const transporter = createTransporter();
  const fromAddress =
    process.env.SMTP_FROM || `"TroNest" <${process.env.SMTP_USER}>`;

  const html = `
    <div style="font-family: 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; padding: 32px 16px; color: #0f172a;">
      <div style="max-width: 480px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 32px;">
        <div style="font-size: 20px; font-weight: 800; color: #16a34a; margin-bottom: 16px;">
          TroNest — Khôi phục mật khẩu
        </div>
        <p style="font-size: 14px; line-height: 1.6; color: #334155; margin: 0 0 16px;">
          Xin chào <strong>${fullName || to}</strong>,
        </p>
        <p style="font-size: 14px; line-height: 1.6; color: #334155; margin: 0 0 20px;">
          Chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản TroNest của bạn. Vui lòng sử dụng mã xác thực OTP dưới đây:
        </p>
        <div style="background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 12px; padding: 18px; text-align: center; margin-bottom: 20px;">
          <span style="font-size: 30px; font-weight: 800; letter-spacing: 8px; color: #0f172a; font-variant-numeric: tabular-nums;">
            ${otp}
          </span>
        </div>
        <p style="font-size: 13px; line-height: 1.5; color: #64748b; margin: 0 0 8px;">
          • Mã xác thực có hiệu lực trong vòng <strong>${expiresInMinutes} phút</strong>.
        </p>
        <p style="font-size: 13px; line-height: 1.5; color: #64748b; margin: 0;">
          • Tuyệt đối không chia sẻ mã này cho bất kỳ ai. Nếu bạn không yêu cầu đặt lại mật khẩu, vui lòng bỏ qua email này.
        </p>
      </div>
    </div>
  `;

  await transporter.sendMail({
    from: fromAddress,
    to,
    subject: `[TroNest] Mã OTP khôi phục mật khẩu của bạn: ${otp}`,
    html
  });

  return {
    delivered: true,
    mode: 'smtp'
  };
};

/**
 * Gửi email chứa liên kết đặt lại mật khẩu.
 */
const sendResetPasswordEmail = async ({ to, fullName, resetUrl, expiresInMinutes = 15 }) => {
  if (!hasSmtpConfig()) {
    if (process.env.NODE_ENV !== 'test') {
      console.info(
        `[TroNest Mail Preview] Liên kết đặt lại mật khẩu cho ${to}: ${resetUrl} (hiệu lực ${expiresInMinutes} phút)`
      );
    }
    return {
      delivered: false,
      mode: 'dev-preview',
      devResetUrl: resetUrl
    };
  }

  const transporter = createTransporter();
  const fromAddress =
    process.env.SMTP_FROM || `"TroNest" <${process.env.SMTP_USER}>`;

  const html = `
    <div style="font-family: 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; padding: 32px 16px; color: #0f172a;">
      <div style="max-width: 500px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 32px; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.05);">
        <div style="font-size: 22px; font-weight: 800; color: #16a34a; margin-bottom: 16px;">
          TroNest — Đặt lại mật khẩu
        </div>
        <p style="font-size: 15px; line-height: 1.6; color: #334155; margin: 0 0 16px;">
          Xin chào <strong>${fullName || to}</strong>,
        </p>
        <p style="font-size: 14px; line-height: 1.6; color: #334155; margin: 0 0 24px;">
          Chúng tôi nhận được yêu cầu đặt lại mật khẩu từ trang cá nhân của bạn. Nhấn vào nút bên dưới để tiến hành đổi mật khẩu:
        </p>
        <div style="text-align: center; margin-bottom: 24px;">
          <a href="${resetUrl}" style="display: inline-block; background-color: #16a34a; color: #ffffff; font-weight: bold; font-size: 15px; text-decoration: none; padding: 14px 28px; border-radius: 9999px; box-shadow: 0 4px 12px rgba(22, 163, 74, 0.3);">
            Đổi mật khẩu ngay
          </a>
        </div>
        <p style="font-size: 13px; line-height: 1.5; color: #64748b; margin: 0 0 10px;">
          Nếu bạn không bấm được vào nút trên, hãy copy và dán liên kết sau vào trình duyệt:
        </p>
        <p style="font-size: 12px; line-height: 1.5; word-break: break-all; color: #2563eb; margin: 0 0 20px;">
          <a href="${resetUrl}" style="color: #2563eb;">${resetUrl}</a>
        </p>
        <hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
        <p style="font-size: 13px; line-height: 1.5; color: #64748b; margin: 0 0 8px;">
          • Liên kết này có hiệu lực trong vòng <strong>${expiresInMinutes} phút</strong>.
        </p>
        <p style="font-size: 13px; line-height: 1.5; color: #64748b; margin: 0;">
          • Nếu bạn không yêu cầu hành động này, vui lòng bỏ qua email và đảm bảo mật khẩu hiện tại vẫn an toàn.
        </p>
      </div>
    </div>
  `;

  await transporter.sendMail({
    from: fromAddress,
    to,
    subject: `[TroNest] Hướng dẫn đặt lại mật khẩu tài khoản`,
    html
  });

  return {
    delivered: true,
    mode: 'smtp'
  };
};

/**
 * Gửi mã OTP xác thực SĐT / hồ sơ chủ trọ (khi chưa có cổng SMS, gửi dự phòng qua email hoặc dev-preview).
 */
const sendVerificationOtpEmail = async ({ to, fullName, phone, otp, expiresInMinutes = 5 }) => {
  if (!hasSmtpConfig()) {
    if (process.env.NODE_ENV !== 'test') {
      console.info(
        `[TroNest KYC OTP Preview] Mã OTP xác thực SĐT ${phone} (${to}): ${otp} (hiệu lực ${expiresInMinutes} phút)`
      );
    }
    return {
      delivered: false,
      mode: 'dev-preview',
      devOtp: otp
    };
  }

  const transporter = createTransporter();
  const fromAddress = process.env.SMTP_FROM || `"TroNest" <${process.env.SMTP_USER}>`;

  const html = `
    <div style="font-family: 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; padding: 32px 16px; color: #0f172a;">
      <div style="max-width: 480px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 32px;">
        <div style="font-size: 20px; font-weight: 800; color: #8C6239; margin-bottom: 16px;">
          TroNest — Xác Thực Chủ Trọ
        </div>
        <p style="font-size: 14px; line-height: 1.6; color: #334155; margin: 0 0 16px;">
          Xin chào <strong>${fullName || to}</strong>,
        </p>
        <p style="font-size: 14px; line-height: 1.6; color: #334155; margin: 0 0 20px;">
          Mã OTP xác thực số điện thoại <strong>${phone}</strong> cho hồ sơ Chủ trọ TroNest của bạn là:
        </p>
        <div style="background: #FAF7F2; border: 1px solid #E6DFD3; border-radius: 12px; padding: 18px; text-align: center; margin-bottom: 20px;">
          <span style="font-size: 30px; font-weight: 800; letter-spacing: 8px; color: #0f172a; font-variant-numeric: tabular-nums;">
            ${otp}
          </span>
        </div>
        <p style="font-size: 13px; line-height: 1.5; color: #64748b; margin: 0;">
          Mã có hiệu lực trong vòng <strong>${expiresInMinutes} phút</strong>. Không chia sẻ mã này cho bất kỳ ai.
        </p>
      </div>
    </div>
  `;

  await transporter.sendMail({
    from: fromAddress,
    to,
    subject: `[TroNest] Mã OTP xác thực Chủ trọ: ${otp}`,
    html
  });

  return {
    delivered: true,
    mode: 'smtp'
  };
};

/**
 * Gửi email thông báo kết quả thẩm định hồ sơ Chủ trọ (Tự duyệt / Admin duyệt / Từ chối).
 */
const sendLandlordDecisionEmail = async ({ to, fullName, decision, level, reason = '' }) => {
  if (!hasSmtpConfig()) {
    if (process.env.NODE_ENV !== 'test') {
      console.info(
        `[TroNest KYC Decision Preview] ${to} -> ${decision} (L${level}) ${reason ? `- ${reason}` : ''}`
      );
    }
    return { delivered: false, mode: 'dev-preview' };
  }

  const transporter = createTransporter();
  const fromAddress = process.env.SMTP_FROM || `"TroNest" <${process.env.SMTP_USER}>`;
  const isApproved = decision === 'APPROVED' || decision === 'AUTO_APPROVED';

  const subject = isApproved
    ? `[TroNest] Hồ sơ Chủ trọ của bạn đã được phê duyệt (Cấp L${level})`
    : `[TroNest] Cập nhật trạng thái hồ sơ xác minh Chủ trọ`;

  const html = `
    <div style="font-family: 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; padding: 32px 16px; color: #0f172a;">
      <div style="max-width: 500px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 32px;">
        <div style="font-size: 20px; font-weight: 800; color: ${isApproved ? '#16a34a' : '#d97706'}; margin-bottom: 16px;">
          TroNest — Kết Quả Thẩm Định Chủ Trọ
        </div>
        <p style="font-size: 14px; line-height: 1.6; color: #334155;">
          Xin chào <strong>${fullName || to}</strong>,
        </p>
        <p style="font-size: 14px; line-height: 1.6; color: #334155;">
          ${
            isApproved
              ? `Hồ sơ Chủ trọ của bạn đã được phê duyệt${decision === 'AUTO_APPROVED' ? ' tự động' : ''} ở cấp độ <strong>L${level}</strong>. Bạn đã có thể bắt đầu đăng tin phòng trọ trên hệ thống TroNest.`
              : `Hồ sơ Chủ trọ của bạn hiện cần bổ sung hoặc đã bị từ chối. Lý do: <strong>${reason || 'Vui lòng kiểm tra lại thông tin hồ sơ'}</strong>.`
          }
        </p>
      </div>
    </div>
  `;

  await transporter.sendMail({
    from: fromAddress,
    to,
    subject,
    html
  });

  return { delivered: true, mode: 'smtp' };
};

module.exports = {
  sendOtpEmail,
  sendResetPasswordEmail,
  sendVerificationOtpEmail,
  sendLandlordDecisionEmail,
  hasSmtpConfig
};

