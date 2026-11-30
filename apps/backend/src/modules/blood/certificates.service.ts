import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { OracleService } from '../../database/oracle.service';
import { AuthUser } from '../../common/guards/jwt-auth.guard';
import { BloodService } from './blood.service';
import { IssueCertificateDto } from './blood.dto';

const ADMIN_ROLES = ['ADMIN', 'SUPER_ADMIN'];

@Injectable()
export class CertificatesService {
  constructor(
    private readonly oracle: OracleService,
    private readonly blood: BloodService,
  ) {}

  private isAdmin(me: AuthUser) {
    return me.roles.some((r) => ADMIN_ROLES.includes(r));
  }

  async issue(me: AuthUser, dto: IssueCertificateDto) {
    // Only verified donors/donations may receive certificates — admin or org admin.
    const donor = await this.oracle.query<{ id: number; status: string }>(
      `SELECT id, status FROM blood_donors WHERE user_id = :u`, { u: dto.userId });
    if (!donor[0]) throw new NotFoundException('User is not a registered donor');
    if (donor[0].status !== 'VERIFIED') {
      throw new ForbiddenException('Certificates require a verified donor profile');
    }
    if (dto.certType === 'DONATION' && dto.referenceId) {
      const rec = await this.oracle.query<{ status: string }>(
        `SELECT status FROM blood_donation_records WHERE id = :id AND donor_id = :d`,
        { id: dto.referenceId, d: donor[0].id });
      if (!rec[0] || rec[0].status !== 'VERIFIED') {
        throw new ForbiddenException('Donation certificate requires a verified donation record');
      }
    }
    const code = `NBD-${Date.now().toString(36).toUpperCase()}-${Math.floor(Math.random() * 1296).toString(36).toUpperCase()}`;
    const id = await this.oracle.transaction(async (conn) => this.blood.insertId(conn,
      `INSERT INTO blood_certificates (id, certificate_code, user_id, cert_type, title,
         reference_id, issued_by, issued_at)
       VALUES (blood_certs_seq.NEXTVAL, :code, :u, :ctype, :title, :ref, :issuer, SYSTIMESTAMP)
       RETURNING id INTO :newId`,
      {
        code, u: dto.userId, ctype: dto.certType, title: dto.title,
        ref: dto.referenceId ?? null, by: me.id,
      }));
    await this.blood.audit(me.id, 'certificate.issue', 'blood_certificates', id, code);
    return { id, certificateCode: code };
  }

  async myCertificates(me: AuthUser) {
    return this.oracle.query(
      `SELECT c.id, c.certificate_code AS certificateCode, c.cert_type AS certType,
              c.title, c.reference_id AS referenceId, c.issued_at AS issuedAt,
              c.revoked_at AS revokedAt, u.display_name AS issuedByName
       FROM blood_certificates c LEFT JOIN users u ON u.id = c.issued_by
       WHERE c.user_id = :u AND c.revoked_at IS NULL ORDER BY c.issued_at DESC`,
      { u: me.id });
  }

  async verify(code: string) {
    const rows = await this.oracle.query<Record<string, unknown>>(
      `SELECT c.certificate_code AS certificateCode, c.cert_type AS certType, c.title,
              c.issued_at AS issuedAt, c.revoked_at AS revokedAt,
              u.display_name AS holderName, d.blood_group AS bloodGroup
       FROM blood_certificates c
       JOIN users u ON u.id = c.user_id
       LEFT JOIN blood_donors d ON d.user_id = u.id
       WHERE c.certificate_code = :code`, { code });
    const r = rows[0];
    if (!r) throw new NotFoundException('Certificate not found');
    const name = String(r.holdername ?? 'Holder');
    return {
      valid: !r.revokedat,
      certificateCode: r.certificatecode,
      certType: r.certtype,
      title: r.title,
      issuedAt: r.issuedat,
      holderName: `${name.charAt(0)}***`,
      bloodGroup: r.bloodgroup ?? null,
    };
  }

  async revoke(me: AuthUser, id: number) {
    if (!this.isAdmin(me)) throw new ForbiddenException('Admin only');
    await this.oracle.execute(
      `UPDATE blood_certificates SET revoked_at = SYSTIMESTAMP WHERE id = :id AND revoked_at IS NULL`,
      { id });
    await this.blood.audit(me.id, 'certificate.revoke', 'blood_certificates', id);
    return { ok: true };
  }
}
