-- Reservation.testMode marked bookings made through a checkout option that was removed in November
-- (0d73ff1). Nothing can set it any more, and no code reads it after this release: every stay is a
-- booked stay and every card payment settles the stay it was taken for.
ALTER TABLE "Reservation" DROP COLUMN "testMode";
