import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/**
 * Placeholder mailer. No SMTP/SMS provider is wired in, so messages are written
 * to the server log. Replace the body of `send` (nodemailer, Resend, SES...)
 * to deliver real email without touching the callers.
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  constructor(private readonly config: ConfigService) {}

  send(to: string, subject: string, text: string) {
    this.logger.warn(`[MAIL not delivered, logged only] to=${to} subject="${subject}"\n${text}`);
  }

  clientUrl() {
    const first = (this.config.get<string>('CLIENT_URL') ?? '').split(',')[0]?.trim();
    return (first || 'http://localhost:3000').replace(/\/$/, '');
  }
}
