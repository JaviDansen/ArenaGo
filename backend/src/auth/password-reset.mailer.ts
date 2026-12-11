import { Inject, Injectable } from "@nestjs/common";
import { ResendEmailVerificationMailer } from "./email-verification-mailer";

export const RESEND_PASSWORD_DELIVERY = Symbol("RESEND_PASSWORD_DELIVERY");
export interface PasswordResetDelivery { isAvailable(): boolean; send(email: string, token: string): Promise<void> }

/** Reutiliza transporte/configuração Resend. Código manual evita depender de novo host/deep link. */
@Injectable()
export class PasswordResetMailer implements PasswordResetDelivery {
  constructor(@Inject(ResendEmailVerificationMailer) private readonly mailer: ResendEmailVerificationMailer) {}
  isAvailable() { return this.mailer.isAvailable(); }
  send(email: string, token: string) { return this.mailer.sendPasswordReset(email, token); }
}
