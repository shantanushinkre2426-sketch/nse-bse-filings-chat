-- CreateEnum
CREATE TYPE "public"."SourceTier" AS ENUM ('OFFICIAL', 'EXCHANGE', 'MULTILATERAL', 'MARKET', 'DERIVED');

-- CreateEnum
CREATE TYPE "public"."Frequency" AS ENUM ('DAILY', 'WEEKLY', 'FORTNIGHTLY', 'MONTHLY', 'QUARTERLY', 'SEMI_ANNUAL', 'ANNUAL', 'IRREGULAR');

-- CreateEnum
CREATE TYPE "public"."Category" AS ENUM ('EXECUTIVE', 'GROWTH', 'INFLATION', 'MONETARY', 'BANKING', 'MARKETS', 'FIXED_INCOME', 'CURRENCY', 'EXTERNAL', 'FISCAL', 'MANUFACTURING', 'CONSUMPTION', 'LABOUR', 'HOUSING', 'AGRICULTURE', 'ENERGY', 'GLOBAL');

-- CreateEnum
CREATE TYPE "public"."Unit" AS ENUM ('PERCENT', 'PERCENT_YOY', 'INDEX', 'INR_CRORE', 'INR_LAKH_CRORE', 'USD_BILLION', 'USD_MILLION', 'INR', 'USD', 'BASIS_POINTS', 'RATIO', 'COUNT', 'MILLION_UNITS', 'THOUSAND_UNITS', 'MM', 'PERCENT_OF_GDP', 'BBL_PER_DAY', 'MEGAWATT', 'TERAWATT_HOUR', 'TONNES_MILLION', 'POINTS');

-- CreateEnum
CREATE TYPE "public"."Polarity" AS ENUM ('HIGHER_IS_BETTER', 'LOWER_IS_BETTER', 'NEUTRAL');

-- CreateEnum
CREATE TYPE "public"."ReleaseImportance" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL');

-- CreateEnum
CREATE TYPE "public"."EtlStatus" AS ENUM ('RUNNING', 'SUCCESS', 'PARTIAL', 'FAILED', 'SKIPPED');

-- CreateEnum
CREATE TYPE "public"."NewsCategory" AS ENUM ('MARKETS', 'ECONOMY', 'POLICY', 'GLOBAL', 'CORPORATE', 'BANKING');

-- CreateEnum
CREATE TYPE "public"."ReportKind" AS ENUM ('DAILY_BRIEF', 'WEEKLY_REVIEW', 'EVENT_NOTE', 'AD_HOC');

-- CreateEnum
CREATE TYPE "public"."Role" AS ENUM ('VIEWER', 'ANALYST', 'ADMIN');

-- CreateEnum
CREATE TYPE "public"."AlertOperator" AS ENUM ('ABOVE', 'BELOW', 'CROSSES_ABOVE', 'CROSSES_BELOW', 'CHANGE_UP_PCT', 'CHANGE_DOWN_PCT', 'ANY_CHANGE');

-- CreateEnum
CREATE TYPE "public"."AlertStatus" AS ENUM ('ACTIVE', 'PAUSED', 'TRIGGERED');

-- CreateTable
CREATE TABLE "public"."Source" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "shortName" TEXT NOT NULL,
    "tier" "public"."SourceTier" NOT NULL,
    "homepage" TEXT,
    "datasetUrl" TEXT,
    "licence" TEXT,
    "typicalLagDays" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Source_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Indicator" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "shortName" TEXT NOT NULL,
    "description" TEXT,
    "methodology" TEXT,
    "category" "public"."Category" NOT NULL,
    "subCategory" TEXT,
    "unit" "public"."Unit" NOT NULL,
    "frequency" "public"."Frequency" NOT NULL,
    "polarity" "public"."Polarity" NOT NULL DEFAULT 'NEUTRAL',
    "decimals" INTEGER NOT NULL DEFAULT 2,
    "scale" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "seasonallyAdjusted" BOOLEAN NOT NULL DEFAULT false,
    "isKeyIndicator" BOOLEAN NOT NULL DEFAULT false,
    "displayOrder" INTEGER NOT NULL DEFAULT 1000,
    "thresholdGreen" DOUBLE PRECISION,
    "thresholdAmber" DOUBLE PRECISION,
    "sourceId" TEXT NOT NULL,
    "connector" TEXT,
    "providerRef" TEXT,
    "fallbackRefs" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "lastObservedAt" TIMESTAMP(3),
    "lastRefreshedAt" TIMESTAMP(3),
    "nextReleaseAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Indicator_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Observation" (
    "id" TEXT NOT NULL,
    "indicatorId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "value" DOUBLE PRECISION NOT NULL,
    "vintage" DATE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "isForecast" BOOLEAN NOT NULL DEFAULT false,
    "isProvisional" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Observation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."ReleaseEvent" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "region" TEXT NOT NULL DEFAULT 'IN',
    "indicatorId" TEXT,
    "scheduledAt" TIMESTAMP(3) NOT NULL,
    "period" TEXT,
    "importance" "public"."ReleaseImportance" NOT NULL DEFAULT 'MEDIUM',
    "consensus" DOUBLE PRECISION,
    "previous" DOUBLE PRECISION,
    "actual" DOUBLE PRECISION,
    "unitLabel" TEXT,
    "sourceName" TEXT,
    "sourceUrl" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ReleaseEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."EtlRun" (
    "id" TEXT NOT NULL,
    "connector" TEXT NOT NULL,
    "status" "public"."EtlStatus" NOT NULL DEFAULT 'RUNNING',
    "sourceId" TEXT,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),
    "durationMs" INTEGER,
    "seriesAttempted" INTEGER NOT NULL DEFAULT 0,
    "seriesSucceeded" INTEGER NOT NULL DEFAULT 0,
    "rowsWritten" INTEGER NOT NULL DEFAULT 0,
    "rowsSkipped" INTEGER NOT NULL DEFAULT 0,
    "resolvedVia" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 1,
    "error" TEXT,
    "detail" JSONB,

    CONSTRAINT "EtlRun_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."NewsItem" (
    "id" TEXT NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "headline" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "sourceName" TEXT NOT NULL,
    "category" "public"."NewsCategory" NOT NULL,
    "publishedAt" TIMESTAMP(3) NOT NULL,
    "summary" TEXT,
    "sentiment" DOUBLE PRECISION,
    "relatedIndicators" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NewsItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."AiReport" (
    "id" TEXT NOT NULL,
    "kind" "public"."ReportKind" NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "context" JSONB,
    "model" TEXT NOT NULL,
    "tokensIn" INTEGER,
    "tokensOut" INTEGER,
    "refDate" DATE NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AiReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."User" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT,
    "image" TEXT,
    "emailVerified" TIMESTAMP(3),
    "passwordHash" TEXT,
    "role" "public"."Role" NOT NULL DEFAULT 'ANALYST',
    "organisation" TEXT,
    "lastLoginAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Account" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "providerAccountId" TEXT NOT NULL,
    "refresh_token" TEXT,
    "access_token" TEXT,
    "expires_at" INTEGER,
    "token_type" TEXT,
    "scope" TEXT,
    "id_token" TEXT,
    "session_state" TEXT,

    CONSTRAINT "Account_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Session" (
    "id" TEXT NOT NULL,
    "sessionToken" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "expires" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."VerificationToken" (
    "identifier" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "expires" TIMESTAMP(3) NOT NULL
);

-- CreateTable
CREATE TABLE "public"."UserSettings" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "theme" TEXT NOT NULL DEFAULT 'dark',
    "density" TEXT NOT NULL DEFAULT 'compact',
    "defaultRange" TEXT NOT NULL DEFAULT '5Y',
    "sectionOrder" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "numberLocale" TEXT NOT NULL DEFAULT 'en-IN',
    "refreshSeconds" INTEGER NOT NULL DEFAULT 60,
    "emailDigest" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserSettings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."PinnedIndicator" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "indicatorId" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PinnedIndicator_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."SavedLayout" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "config" JSONB NOT NULL,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SavedLayout_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Alert" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "indicatorId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "operator" "public"."AlertOperator" NOT NULL,
    "threshold" DOUBLE PRECISION NOT NULL,
    "lookback" INTEGER NOT NULL DEFAULT 1,
    "status" "public"."AlertStatus" NOT NULL DEFAULT 'ACTIVE',
    "cooldownMinutes" INTEGER NOT NULL DEFAULT 720,
    "lastTriggeredAt" TIMESTAMP(3),
    "lastValue" DOUBLE PRECISION,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Alert_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."AlertEvent" (
    "id" TEXT NOT NULL,
    "alertId" TEXT NOT NULL,
    "triggeredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "value" DOUBLE PRECISION NOT NULL,
    "previous" DOUBLE PRECISION,
    "message" TEXT NOT NULL,
    "acknowledged" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "AlertEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Source_code_key" ON "public"."Source"("code");

-- CreateIndex
CREATE INDEX "Source_tier_idx" ON "public"."Source"("tier");

-- CreateIndex
CREATE UNIQUE INDEX "Indicator_code_key" ON "public"."Indicator"("code");

-- CreateIndex
CREATE INDEX "Indicator_category_displayOrder_idx" ON "public"."Indicator"("category", "displayOrder");

-- CreateIndex
CREATE INDEX "Indicator_isKeyIndicator_idx" ON "public"."Indicator"("isKeyIndicator");

-- CreateIndex
CREATE INDEX "Indicator_connector_idx" ON "public"."Indicator"("connector");

-- CreateIndex
CREATE INDEX "Observation_indicatorId_date_idx" ON "public"."Observation"("indicatorId", "date" DESC);

-- CreateIndex
CREATE INDEX "Observation_date_idx" ON "public"."Observation"("date");

-- CreateIndex
CREATE UNIQUE INDEX "Observation_indicatorId_date_vintage_key" ON "public"."Observation"("indicatorId", "date", "vintage");

-- CreateIndex
CREATE INDEX "ReleaseEvent_scheduledAt_idx" ON "public"."ReleaseEvent"("scheduledAt");

-- CreateIndex
CREATE INDEX "ReleaseEvent_region_scheduledAt_idx" ON "public"."ReleaseEvent"("region", "scheduledAt");

-- CreateIndex
CREATE INDEX "EtlRun_connector_startedAt_idx" ON "public"."EtlRun"("connector", "startedAt" DESC);

-- CreateIndex
CREATE INDEX "EtlRun_status_idx" ON "public"."EtlRun"("status");

-- CreateIndex
CREATE UNIQUE INDEX "NewsItem_fingerprint_key" ON "public"."NewsItem"("fingerprint");

-- CreateIndex
CREATE INDEX "NewsItem_publishedAt_idx" ON "public"."NewsItem"("publishedAt" DESC);

-- CreateIndex
CREATE INDEX "NewsItem_category_publishedAt_idx" ON "public"."NewsItem"("category", "publishedAt" DESC);

-- CreateIndex
CREATE INDEX "AiReport_createdAt_idx" ON "public"."AiReport"("createdAt" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "AiReport_kind_refDate_key" ON "public"."AiReport"("kind", "refDate");

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "public"."User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "Account_provider_providerAccountId_key" ON "public"."Account"("provider", "providerAccountId");

-- CreateIndex
CREATE UNIQUE INDEX "Session_sessionToken_key" ON "public"."Session"("sessionToken");

-- CreateIndex
CREATE UNIQUE INDEX "VerificationToken_token_key" ON "public"."VerificationToken"("token");

-- CreateIndex
CREATE UNIQUE INDEX "VerificationToken_identifier_token_key" ON "public"."VerificationToken"("identifier", "token");

-- CreateIndex
CREATE UNIQUE INDEX "UserSettings_userId_key" ON "public"."UserSettings"("userId");

-- CreateIndex
CREATE INDEX "PinnedIndicator_userId_position_idx" ON "public"."PinnedIndicator"("userId", "position");

-- CreateIndex
CREATE UNIQUE INDEX "PinnedIndicator_userId_indicatorId_key" ON "public"."PinnedIndicator"("userId", "indicatorId");

-- CreateIndex
CREATE UNIQUE INDEX "SavedLayout_userId_name_key" ON "public"."SavedLayout"("userId", "name");

-- CreateIndex
CREATE INDEX "Alert_userId_status_idx" ON "public"."Alert"("userId", "status");

-- CreateIndex
CREATE INDEX "Alert_indicatorId_status_idx" ON "public"."Alert"("indicatorId", "status");

-- CreateIndex
CREATE INDEX "AlertEvent_alertId_triggeredAt_idx" ON "public"."AlertEvent"("alertId", "triggeredAt" DESC);

-- AddForeignKey
ALTER TABLE "public"."Indicator" ADD CONSTRAINT "Indicator_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "public"."Source"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Observation" ADD CONSTRAINT "Observation_indicatorId_fkey" FOREIGN KEY ("indicatorId") REFERENCES "public"."Indicator"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ReleaseEvent" ADD CONSTRAINT "ReleaseEvent_indicatorId_fkey" FOREIGN KEY ("indicatorId") REFERENCES "public"."Indicator"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."EtlRun" ADD CONSTRAINT "EtlRun_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "public"."Source"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Account" ADD CONSTRAINT "Account_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Session" ADD CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."UserSettings" ADD CONSTRAINT "UserSettings_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."PinnedIndicator" ADD CONSTRAINT "PinnedIndicator_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."PinnedIndicator" ADD CONSTRAINT "PinnedIndicator_indicatorId_fkey" FOREIGN KEY ("indicatorId") REFERENCES "public"."Indicator"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."SavedLayout" ADD CONSTRAINT "SavedLayout_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Alert" ADD CONSTRAINT "Alert_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Alert" ADD CONSTRAINT "Alert_indicatorId_fkey" FOREIGN KEY ("indicatorId") REFERENCES "public"."Indicator"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."AlertEvent" ADD CONSTRAINT "AlertEvent_alertId_fkey" FOREIGN KEY ("alertId") REFERENCES "public"."Alert"("id") ON DELETE CASCADE ON UPDATE CASCADE;
