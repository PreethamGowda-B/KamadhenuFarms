import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAdminSessionFromRequest } from '@/lib/auth';

const DEFAULT_BUSINESS_SETTINGS = {
  id: 1,
  businessName: 'KAMADHENU HONEY FARMS',
  brandName: 'KMD Farms',
  address:
    'Cholanayakanahalli, Magadi Main Road, Taverekere, Bangalore Urban, Karnataka - 562130',
  website: 'https://kamadhenuhoneyfarms.in',
  phone: '+91 9980114675',
  fssaiNumber: '21226010001201' as string | null,
  gstin: null as string | null,
  gstEnabled: false,
  defaultGstRate: 0,
  businessEmail: null as string | null,
  upiId: null as string | null,
  bankName: null as string | null,
  bankAccountName: null as string | null,
  bankAccountNumber: null as string | null,
  bankIfsc: null as string | null,
};

export async function GET(req: NextRequest) {
  try {
    const admin = getAdminSessionFromRequest(req);
    if (!admin) {
      return NextResponse.json(
        { success: false, message: '403 Unauthorized: Admin session required' },
        { status: 403 }
      );
    }

    const existing = await prisma.businessSettings.findUnique({ where: { id: 1 } });
    return NextResponse.json({
      success: true,
      settings: existing || DEFAULT_BUSINESS_SETTINGS,
    });
  } catch (error) {
    console.error('Fetch business settings error:', error);
    return NextResponse.json(
      { success: false, message: 'Failed to load business settings' },
      { status: 500 }
    );
  }
}

export async function PUT(req: NextRequest) {
  try {
    const admin = getAdminSessionFromRequest(req);
    if (!admin) {
      return NextResponse.json(
        { success: false, message: '403 Unauthorized: Admin session required' },
        { status: 403 }
      );
    }

    const body = await req.json();
    const fssaiNumber =
      typeof body.fssaiNumber === 'string' && body.fssaiNumber.trim()
        ? body.fssaiNumber.trim()
        : null;
    if (fssaiNumber && !/^[A-Za-z0-9-]{8,20}$/.test(fssaiNumber)) {
      return NextResponse.json(
        { success: false, message: 'FSSAI number must be 8-20 alphanumeric characters.' },
        { status: 400 }
      );
    }

    const gstin =
      typeof body.gstin === 'string' && body.gstin.trim()
        ? body.gstin.trim().toUpperCase()
        : null;
    if (gstin && !/^[0-9A-Z]{15}$/.test(gstin)) {
      return NextResponse.json(
        { success: false, message: 'GSTIN must be a valid 15-character alphanumeric code.' },
        { status: 400 }
      );
    }

    const gstEnabled = Boolean(body.gstEnabled);
    const defaultGstRate = Number(body.defaultGstRate || 0);
    if (!Number.isFinite(defaultGstRate) || defaultGstRate < 0 || defaultGstRate > 28) {
      return NextResponse.json(
        { success: false, message: 'Default GST rate must be between 0% and 28%.' },
        { status: 400 }
      );
    }

    const data = {
      businessName:
        typeof body.businessName === 'string' && body.businessName.trim()
          ? body.businessName.trim()
          : DEFAULT_BUSINESS_SETTINGS.businessName,
      brandName:
        typeof body.brandName === 'string' && body.brandName.trim()
          ? body.brandName.trim()
          : DEFAULT_BUSINESS_SETTINGS.brandName,
      address:
        typeof body.address === 'string' && body.address.trim()
          ? body.address.trim()
          : DEFAULT_BUSINESS_SETTINGS.address,
      website:
        typeof body.website === 'string' && body.website.trim()
          ? body.website.trim()
          : DEFAULT_BUSINESS_SETTINGS.website,
      phone:
        typeof body.phone === 'string' && body.phone.trim()
          ? body.phone.trim()
          : DEFAULT_BUSINESS_SETTINGS.phone,
      fssaiNumber,
      gstin,
      gstEnabled,
      defaultGstRate,
      businessEmail:
        typeof body.businessEmail === 'string' && body.businessEmail.trim()
          ? body.businessEmail.trim()
          : null,
      upiId:
        typeof body.upiId === 'string' && body.upiId.trim() ? body.upiId.trim() : null,
      bankName:
        typeof body.bankName === 'string' && body.bankName.trim() ? body.bankName.trim() : null,
      bankAccountName:
        typeof body.bankAccountName === 'string' && body.bankAccountName.trim()
          ? body.bankAccountName.trim()
          : null,
      bankAccountNumber:
        typeof body.bankAccountNumber === 'string' && body.bankAccountNumber.trim()
          ? body.bankAccountNumber.trim()
          : null,
      bankIfsc:
        typeof body.bankIfsc === 'string' && body.bankIfsc.trim()
          ? body.bankIfsc.trim().toUpperCase()
          : null,
      updatedBy: admin.email,
    };

    const settings = await prisma.$transaction(async (tx) => {
      const saved = await tx.businessSettings.upsert({
        where: { id: 1 },
        create: { id: 1, ...data },
        update: data,
      });

      await tx.auditLog.create({
        data: {
          adminEmail: admin.email,
          action: 'UPDATE_BUSINESS_SETTINGS',
          details: JSON.stringify({
            fssaiConfigured: Boolean(fssaiNumber),
            gstEnabled,
            defaultGstRate,
          }),
        },
      });

      return saved;
    });

    return NextResponse.json({ success: true, settings });
  } catch (error) {
    console.error('Update business settings error:', error);
    return NextResponse.json(
      { success: false, message: 'Failed to save business settings' },
      { status: 500 }
    );
  }
}
