const RESEND_URL = "https://api.resend.com/emails";

export const isEmailConfigured = (): boolean => Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);

/** Sends a plain transactional email through Resend's REST API. Throws on a non-2xx response. */
export const sendEmail = async ({ to, subject, text }: { to: string; subject: string; text: string }): Promise<void> => {
  const response = await fetch(RESEND_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ from: process.env.EMAIL_FROM, to, subject, text }),
  });

  if (!response.ok) {
    throw new Error(`Email send failed with status ${response.status}`);
  }
};
