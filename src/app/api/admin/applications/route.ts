import { NextRequest, NextResponse } from 'next/server';
import { 
  getApplicationsStore, 
  updateApplicationStatusStore, 
  addApplicationNoteStore,
  updateApplicationWhatsAppStatusStore,
  ApplicationRecord
} from '@/lib/store';
import { prisma } from '@/lib/prisma';
import { 
  sendEmail, 
  getHiredSelectionTemplate, 
  getPoliteRejectionTemplate, 
  getInterviewScheduleTemplate 
} from '@/lib/email';
import { sendWhatsAppMessage } from '@/lib/whatsapp';
import { logAdminAction } from '@/lib/audit';
import { getAdminSessionFromRequest } from '@/lib/auth';

export async function GET(req: NextRequest) {
  const admin = getAdminSessionFromRequest(req);
  if (!admin || admin.role !== 'ADMIN') {
    return NextResponse.json(
      { success: false, message: '403 Unauthorized: Admin session required' },
      { status: 403 }
    );
  }

  const { searchParams } = new URL(req.url);
  const statusFilter = searchParams.get('status')?.trim().toUpperCase() || '';
  const search = searchParams.get('search')?.trim() || '';
  const limitParam = parseInt(searchParams.get('limit') || '100', 10);
  const limit = Math.min(Math.max(1, isNaN(limitParam) ? 100 : limitParam), 250);

  let apps: ApplicationRecord[] = [];
  let isDbQueried = false;
  let metrics = {
    total: 0,
    today: 0,
    shortlisted: 0,
    hired: 0,
    rejected: 0,
    conversionRate: 0,
  };

  // Query PostgreSQL via Prisma if DATABASE_URL is set
  // NOTE: onboardingDocuments and heavy base64 URLs are excluded here for fast list rendering
  if (process.env.DATABASE_URL) {
    try {
      const where: any = {};
      if (statusFilter && statusFilter !== 'ALL') {
        if (statusFilter === 'HIRED') {
          where.status = { in: ['HIRED', 'SELECTED'] };
        } else {
          where.status = statusFilter;
        }
      }
      if (search) {
        where.OR = [
          { fullName: { contains: search, mode: 'insensitive' } },
          { applicationNo: { contains: search, mode: 'insensitive' } },
          { mobileNumber: { contains: search } },
          { email: { contains: search, mode: 'insensitive' } },
          { city: { contains: search, mode: 'insensitive' } },
        ];
      }

      const nowDate = new Date();
      const startOfToday = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate());

      const [dbApps, statusGroups, todayCount] = await Promise.all([
        prisma.application.findMany({
          where,
          orderBy: { createdAt: 'desc' },
          take: limit,
          select: {
            id: true,
            applicationNo: true,
            fullName: true,
            mobileNumber: true,
            whatsAppNumber: true,
            email: true,
            gender: true,
            age: true,
            city: true,
            state: true,
            pinCode: true,
            hasBike: true,
            hasDrivingLicense: true,
            salesExperience: true,
            currentOccupation: true,
            languagesKnown: true,
            preferredSalesArea: true,
            whyJoin: true,
            status: true,
            role: true,
            rating: true,
            interviewDate: true,
            interviewTime: true,
            interviewLocation: true,
            interviewLink: true,
            workingTerritory: true,
            joiningDate: true,
            hiringEmailStatus: true,
            createdAt: true,
            updatedAt: true,
            notes: {
              select: {
                id: true,
                author: true,
                content: true,
                createdAt: true,
              },
              orderBy: { createdAt: 'desc' },
              take: 10,
            },
          },
        }),
        prisma.application.groupBy({
          by: ['status'],
          _count: { id: true },
        }),
        prisma.application.count({
          where: { createdAt: { gte: startOfToday } },
        }),
      ]);

      apps = dbApps.map((a) => ({
        ...a,
        notes: (a.notes || []).map((n) => ({
          ...n,
          createdAt: n.createdAt ? new Date(n.createdAt).toISOString() : new Date().toISOString(),
        })),
        createdAt: a.createdAt ? new Date(a.createdAt).toISOString() : new Date().toISOString(),
        updatedAt: a.updatedAt ? new Date(a.updatedAt).toISOString() : new Date().toISOString(),
      })) as unknown as ApplicationRecord[];

      const statusCounts: Record<string, number> = {};
      let totalAll = 0;
      for (const g of statusGroups) {
        statusCounts[g.status] = g._count.id;
        totalAll += g._count.id;
      }

      const hiredCount = (statusCounts['SELECTED'] || 0) + (statusCounts['HIRED'] || 0);
      metrics = {
        total: totalAll,
        today: todayCount,
        shortlisted: (statusCounts['INTERVIEW_SCHEDULED'] || 0) + (statusCounts['REVIEWED'] || 0),
        hired: hiredCount,
        rejected: statusCounts['REJECTED'] || 0,
        conversionRate: totalAll > 0 ? Math.round((hiredCount / totalAll) * 100) : 0,
      };

      isDbQueried = true;
    } catch (e) {
      console.error('Prisma query failed, falling back to local store:', e);
    }
  }

  if (!isDbQueried && apps.length === 0) {
    apps = getApplicationsStore().map((a) => ({ ...a, notes: a.notes ?? [] }));
    const total = apps.length;
    const hired = apps.filter((a) => a.status === 'SELECTED' || a.status === 'HIRED').length;
    metrics = {
      total,
      today: apps.filter((a) => new Date(a.createdAt).toDateString() === new Date().toDateString()).length,
      shortlisted: apps.filter((a) => a.status === 'INTERVIEW_SCHEDULED' || a.status === 'REVIEWED').length,
      hired,
      rejected: apps.filter((a) => a.status === 'REJECTED').length,
      conversionRate: total > 0 ? Math.round((hired / total) * 100) : 0,
    };
  }

  return NextResponse.json({
    success: true,
    data: apps,
    metrics,
  });
}

export async function PATCH(req: NextRequest) {
  try {
    const admin = getAdminSessionFromRequest(req);
    if (!admin || admin.role !== 'ADMIN') {
      return NextResponse.json(
        { success: false, message: '403 Unauthorized: Admin session required' },
        { status: 403 }
      );
    }

    const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '127.0.0.1';
    const body = await req.json();
    const { id, status, note, author, interviewDate, interviewTime, interviewLocation, interviewLink } = body;

    if (!id) {
      return NextResponse.json({ success: false, message: 'Application ID is required' }, { status: 400 });
    }

    let updated: ApplicationRecord | null = null;

    // Prisma DB Sync
    if (process.env.DATABASE_URL) {
      try {
        const updateData: any = {};
        if (status) updateData.status = status;
        if (interviewDate) updateData.interviewDate = interviewDate;
        if (interviewTime) updateData.interviewTime = interviewTime;
        if (interviewLocation) updateData.interviewLocation = interviewLocation;
        if (interviewLink) updateData.interviewLink = interviewLink;

        const dbRes = await prisma.application.update({
          where: { id },
          data: updateData,
          include: { notes: true },
        });

        if (dbRes) {
          updated = {
            ...dbRes,
            notes: dbRes.notes.map((n) => ({ ...n, createdAt: n.createdAt.toISOString() })),
            createdAt: dbRes.createdAt.toISOString(),
            updatedAt: dbRes.updatedAt.toISOString(),
          } as unknown as ApplicationRecord;
        }
      } catch (dbErr) {
        console.error('Prisma PATCH failed, falling back to store:', dbErr);
      }
    }

    // Local Store Sync
    if (status) {
      const interviewDetails = { date: interviewDate, time: interviewTime, location: interviewLocation, link: interviewLink };
      const storeUpdated = updateApplicationStatusStore(id, status, interviewDetails);
      if (!updated) updated = storeUpdated;
    }

    if (updated && status) {
      logAdminAction(author || 'admin@kamadhenuhoneyfarms.in', `STATUS_CHANGE_${status}`, id, `New Status: ${status}`, ip);

      // Dispatches on Status Changes (parallelized with bounded timeout so UI never hangs >5s)
      if (status === 'HIRED' || status === 'SELECTED') {
        const isAlreadySent = updated.hiringEmailStatus === 'SENT';

        const emailTask = !isAlreadySent
          ? sendEmail({
              to: updated.email,
              subject: `Congratulations! Selected as Sales Executive (Field Sales) - Kamadhenu Honey Farms (${updated.applicationNo})`,
              html: getHiredSelectionTemplate(updated.fullName, updated.applicationNo),
            })
              .then(async (emailResult) => {
                if (process.env.DATABASE_URL) {
                  await (prisma as any).application
                    .update({
                      where: { id },
                      data: {
                        hiringEmailStatus: emailResult.success ? 'SENT' : 'FAILED',
                        hiringEmailSentAt: emailResult.success ? new Date() : null,
                      },
                    })
                    .catch(() => {});
                }
              })
              .catch((mailErr) => console.error('Failed to send hiring confirmation email:', mailErr))
          : Promise.resolve();

        const waTask = sendWhatsAppMessage({
          to: updated.whatsAppNumber || updated.mobileNumber,
          name: updated.fullName,
          type: 'HIRED',
        })
          .then((waRes) => updateApplicationWhatsAppStatusStore(id, waRes.success ? 'SENT' : 'FAILED'))
          .catch(() => {});

        await Promise.race([
          Promise.allSettled([emailTask, waTask]),
          new Promise((resolve) => setTimeout(resolve, 4000)),
        ]);
      } else if (status === 'REJECTED') {
        const emailTask = sendEmail({
          to: updated.email,
          subject: `Update regarding your Sales Agent Application - Kamadhenu Honey Farms (${updated.applicationNo})`,
          html: getPoliteRejectionTemplate(updated.fullName, updated.applicationNo),
        }).catch(() => {});

        const waTask = sendWhatsAppMessage({
          to: updated.whatsAppNumber || updated.mobileNumber,
          name: updated.fullName,
          type: 'REJECTED',
        })
          .then((waRes) => updateApplicationWhatsAppStatusStore(id, waRes.success ? 'SENT' : 'FAILED'))
          .catch(() => {});

        await Promise.race([
          Promise.allSettled([emailTask, waTask]),
          new Promise((resolve) => setTimeout(resolve, 4000)),
        ]);
      } else if (status === 'INTERVIEW_SCHEDULED') {
        const dateStr = interviewDate || 'To be confirmed';
        const timeStr = interviewTime || 'To be confirmed';
        const locStr = interviewLocation || interviewLink || 'Phone Interview Call';

        const emailTask = sendEmail({
          to: updated.email,
          subject: `Phone Interview Invitation - Kamadhenu Honey Farms (${updated.applicationNo})`,
          html: getInterviewScheduleTemplate(updated.fullName, updated.applicationNo, dateStr, timeStr, locStr),
        }).catch(() => {});

        const waTask = sendWhatsAppMessage({
          to: updated.whatsAppNumber || updated.mobileNumber,
          name: updated.fullName,
          type: 'INTERVIEW_SCHEDULED',
          details: { interviewDate: dateStr, interviewTime: timeStr, location: locStr },
        })
          .then((waRes) => updateApplicationWhatsAppStatusStore(id, waRes.success ? 'SENT' : 'FAILED'))
          .catch(() => {});

        await Promise.race([
          Promise.allSettled([emailTask, waTask]),
          new Promise((resolve) => setTimeout(resolve, 4000)),
        ]);
      }
    }

    if (note) {
      if (process.env.DATABASE_URL) {
        try {
          await prisma.applicationNote.create({
            data: { applicationId: id, author: author || 'Admin', content: note },
          });
        } catch (e) {}
      }
      const storeUpdated = addApplicationNoteStore(id, author || 'Admin', note);
      if (!updated) updated = storeUpdated;
      if (updated) {
        logAdminAction(author || 'admin@kamadhenuhoneyfarms.in', 'NOTE_ADDED', id, note, ip);
      }
    }

    if (!updated) {
      return NextResponse.json({ success: false, message: 'Application not found' }, { status: 404 });
    }

    let allApps = getApplicationsStore();
    if (process.env.DATABASE_URL) {
      try {
        const dbAll = await prisma.application.findMany();
        if (dbAll && dbAll.length > 0) {
          allApps = dbAll as unknown as ApplicationRecord[];
        }
      } catch (e) {}
    }

    const total = allApps.length;
    const today = allApps.filter((a) => new Date(a.createdAt).toDateString() === new Date().toDateString()).length;
    const shortlisted = allApps.filter((a) => a.status === 'INTERVIEW_SCHEDULED' || a.status === 'REVIEWED').length;
    const hired = allApps.filter((a) => a.status === 'SELECTED').length;
    const rejected = allApps.filter((a) => a.status === 'REJECTED').length;
    const conversionRate = total > 0 ? Math.round((hired / total) * 100) : 0;

    return NextResponse.json({
      success: true,
      data: updated,
      metrics: {
        total,
        today,
        shortlisted,
        hired,
        rejected,
        conversionRate,
      },
    });
  } catch (error: any) {
    console.error('PATCH /api/admin/applications error:', error);
    return NextResponse.json({ success: false, message: 'Failed to execute status update' }, { status: 500 });
  }
}
