-- AlterTable
ALTER TABLE "User" ADD COLUMN     "faceDescriptor" JSONB,
ADD COLUMN     "faceEnrolledAt" TIMESTAMP(3);
