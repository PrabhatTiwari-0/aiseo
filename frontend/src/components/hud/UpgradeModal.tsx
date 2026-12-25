"use client";

import { supportEmail } from "@/lib/site";
import { Check, Loader2, Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { startStripeCheckout } from "@/lib/api";
import { useAiseoStore } from "@/store/useAiseoStore";
import type { PlanTier } from "@/types/aiseo";

const UPGRADE_TIERS: Array<{
  tier: PlanTier;
  name: string;
  price: string;
  highlights: string[];
}> = [
  {
    tier: "starter",
    name: "Starter",
    price: "$49/mo",
    highlights: ["60 scans & 150 AI checks/mo", "Gemini + Perplexity", "Citation outreach board"],
  },
  {
    tier: "growth",
    name: "Growth",
    price: "$149/mo",
    highlights: ["All 3 engines + 500 checks/mo", "Headless JS-vs-HTML diff", "PDF Reports & BYOK"],
  },
  {
    tier: "agency",
    name: "Agency",
    price: "$299/mo",
    highlights: ["25 client workspaces", "2,000 scans & 1,500 checks/mo", "Up to 100 questions/scan + BYOK"],
  },
];

export function UpgradeModal() {
  const modal = useAiseoStore((s) => s.upgradeModal);
  const billingReady = useAiseoStore((s) => s.health?.billing_ready);
  const user = useAiseoStore((s) => s.user);
  const setUpgradeModal = useAiseoStore((s) => s.setUpgradeModal);
  const router = useRouter();

  const [loadingTier, setLoadingTier] = useState<PlanTier | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [billingUnconfigured, setBillingUnconfigured] = useState(false);

  const close = () => {
    setBillingUnconfigured(false);
    setUpgradeModal({ open: false });
  };

  const handleUpgrade = async (tier: PlanTier) => {
    if (!user) {
      // Not signed in: create an account on the full page, which then continues to checkout for this plan.
      close();
      router.push(`/signup?plan=${encodeURIComponent(tier)}`);
      return;
    }
    setLoadingTier(tier);
    setError(null);
    setBillingUnconfigured(false);
    try {
      const checkoutUrl = await startStripeCheckout(tier);
      if (checkoutUrl && typeof window !== "undefined") {
        window.location.href = checkoutUrl;
        return;
      }
      setBillingUnconfigured(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not upgrade plan");
    } finally {
      setLoadingTier(null);
    }
  };

  return (
    <Dialog
      open={modal.open}
      onClose={close}
      title={billingReady ? "Upgrade your OpticGEO plan" : "Paid plans are coming after beta"}
      description={
        modal.reason ||
        "Unlock multi-engine AI probes, headless JS-vs-HTML diffing, and higher scan quotas."
      }
    >
      <div className="space-y-3">
        {UPGRADE_TIERS.map((item) => {
          const isRecommended = modal.requiredPlan === item.tier;
          const isCurrent = user?.plan_tier === item.tier;
          return (
            <div
              key={item.tier}
              className={`rounded-[10px] border p-3.5 ${
                isRecommended ? "border-accent bg-accent/5" : "border-line bg-canvas"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-[14px] font-semibold text-ink">{item.name}</span>
                  <span className="text-[13px] text-accent">{item.price}</span>
                  {isRecommended && (
                    <Badge tone="accent">
                      <Sparkles className="mr-1 h-3 w-3" />
                      Required
                    </Badge>
                  )}
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant={isRecommended ? "primary" : "secondary"}
                  disabled={!billingReady || isCurrent || loadingTier !== null}
                  onClick={() => handleUpgrade(item.tier)}
                >
                  {loadingTier === item.tier && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>{isCurrent ? "Current Plan" : !billingReady ? "Coming after beta" : user ? `Switch to ${item.name}` : "Sign in to Upgrade"}</span>
                </Button>
              </div>
              <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-ink-2">
                {item.highlights.map((h) => (
                  <li key={h} className="flex items-center gap-1">
                    <Check className="h-3 w-3 text-success" />
                    {h}
                  </li>
                ))}
              </ul>
            </div>
          );
        })}

        {billingUnconfigured && (
          <div className="rounded-[8px] border border-line bg-subtle px-3 py-2 text-[12px] text-ink-2">
            Billing isn&apos;t configured yet.{" "}
            <a href={`mailto:${supportEmail}`} className="font-medium text-accent underline">
              Contact us
            </a>{" "}
            to activate this plan.
          </div>
        )}

        {error && (
          <div className="rounded-[8px] border border-error/40 bg-error/10 px-3 py-2 text-[12px] text-error">
            {error}
          </div>
        )}
      </div>
    </Dialog>
  );
}
