import { hashSync } from "bcryptjs";
import { DocumentStatus, PrismaClient, UserRole } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const passwordHash = hashSync("password123", 10);

  const users = [
    { email: "admin@example.com", name: "Avery Admin", role: UserRole.ADMIN },
    { email: "ops@example.com", name: "Owen Ops", role: UserRole.OPS },
    { email: "reviewer@example.com", name: "Riley Reviewer", role: UserRole.REVIEWER },
    { email: "viewer@example.com", name: "Veda Viewer", role: UserRole.VIEWER },
  ];

  for (const user of users) {
    await prisma.user.upsert({
      where: { email: user.email },
      update: {
        name: user.name,
        role: user.role,
        passwordHash,
      },
      create: {
        ...user,
        passwordHash,
      },
    });
  }

  const admin = await prisma.user.findUniqueOrThrow({
    where: { email: "admin@example.com" },
  });

  const existing = await prisma.document.findFirst({
    where: { sourceFilename: "sample-invoice-1001.pdf" },
  });

  if (!existing) {
    await prisma.document.create({
      data: {
        title: "Seeded sample invoice",
        sourceFilename: "sample-invoice-1001.pdf",
        mimeType: "application/pdf",
        storagePath: "storage/uploads/sample-invoice-1001.pdf",
        status: DocumentStatus.UPLOADED,
        uploadedById: admin.id,
      },
    });
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
