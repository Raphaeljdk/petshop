CREATE TABLE "CarouselSignal" (
  "sessionDay" TEXT NOT NULL,
  "day" TIMESTAMP(3) NOT NULL,
  "banner" TEXT NOT NULL,
  "step" TEXT NOT NULL,
  PRIMARY KEY ("sessionDay", "banner", "step")
);
CREATE INDEX "CarouselSignal_day_banner_step_idx" ON "CarouselSignal" ("day", "banner", "step");
