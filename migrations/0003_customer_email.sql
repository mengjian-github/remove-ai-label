-- Paid orders keep the buyer email the provider verified, so a signed-in
-- visitor on another device can restore the same entitlement by that email.
ALTER TABLE orders ADD COLUMN customer_email TEXT;
