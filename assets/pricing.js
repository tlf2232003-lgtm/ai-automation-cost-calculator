(function () {
  // Verified Dec 2026 pricing data (USD)
  const PRICING = {
    lastVerified: "December 2026",
    makeCore: [
      { credits: 1000, label: "Free (1k credits)", annualMo: 0, monthlyMo: 0 },
      { credits: 10000, label: "Core 10k", annualMo: 12, monthlyMo: 16 },
      { credits: 20000, label: "Core 20k", annualMo: 21, monthlyMo: 28 },
      { credits: 40000, label: "Core 40k", annualMo: 38, monthlyMo: 51 },
      { credits: 80000, label: "Core 80k", annualMo: 72, monthlyMo: 97 },
      { credits: 150000, label: "Core 150k", annualMo: 129, monthlyMo: 172 },
      { credits: 300000, label: "Core 300k", annualMo: 246, monthlyMo: 328 },
      { credits: 500000, label: "Pro 500k", annualMo: 410, monthlyMo: 483 },
      { credits: 750000, label: "Pro 750k", annualMo: 577, monthlyMo: 679 },
      { credits: 1000000, label: "Pro 1M", annualMo: 749, monthlyMo: 881 }
    ],
    n8nCloud: [
      { executions: 2500, label: "Starter (2.5k runs)", annualMo: 20, monthlyMo: 24 },
      { executions: 10000, label: "Pro 10k (10k runs)", annualMo: 50, monthlyMo: 60 },
      { executions: 50000, label: "Pro 50k (50k runs)", annualMo: 120, monthlyMo: 144 }
    ],
    hostingerVps: [
      {
        maxExecutions: 15000,
        label: "n8n VPS VM 1 (1 vCPU / 4 GB RAM)",
        introMo: 4.99,
        renewalMo: 9.99,
        monthlyMo: 9.99
      },
      {
        maxExecutions: 60000,
        label: "n8n VPS VM 2 (2 vCPU / 6–8 GB RAM)",
        introMo: 6.79,
        renewalMo: 12.99,
        monthlyMo: 12.99
      },
      {
        maxExecutions: Infinity,
        label: "KVM 4 (4 vCPU / 16 GB RAM, Queue Mode)",
        introMo: 12.99,
        renewalMo: 28.99,
        monthlyMo: 28.99
      }
    ]
  };

  // Monthly runs per 1 scheduled workflow (30-day month = 43,200 min)
  const POLLING_RUNS = {
    off: { label: "Off (Webhook / Event-driven)", runsPerWorkflow: 0 },
    "60m": { label: "Every 1 hour (720 runs/mo)", runsPerWorkflow: 720 },
    "15m": { label: "Every 15 min (2,880 runs/mo)", runsPerWorkflow: 2880 },
    "5m": { label: "Every 5 min (8,640 runs/mo)", runsPerWorkflow: 8640 },
    "1m": { label: "Every 1 min (43,200 runs/mo)", runsPerWorkflow: 43200 }
  };

  const DEFAULT_AFFILIATES = {
    make: {
      url: "https://www.make.com/",
      cta: "Try Make Free →",
      sub: "Best under 10k ops/mo"
    },
    n8n_cloud: {
      url: "https://n8n.io/",
      cta: "Start n8n Cloud →",
      sub: "Zero server maintenance"
    },
    hostinger_vps: {
      url: "https://www.hostinger.com/vps-hosting",
      cta: "Self-Host on Hostinger ($4.99/mo) →",
      sub: "Unlimited executions · 1-click n8n"
    }
  };

  let affiliates = JSON.parse(JSON.stringify(DEFAULT_AFFILIATES));

  function normalizeAffiliate(raw, fallback) {
    if (!raw) return fallback;
    if (typeof raw === "string") {
      return { url: raw, cta: fallback.cta, sub: fallback.sub };
    }
    return {
      url: raw.url || fallback.url,
      cta: raw.cta ? (raw.cta.endsWith("→") ? raw.cta : `${raw.cta} →`) : fallback.cta,
      sub: raw.sub || fallback.sub
    };
  }

  async function loadAffiliates(rootPath) {
    try {
      const res = await fetch(rootPath + "affiliates.json", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      const src = data.links || data;
      affiliates = {
        make: normalizeAffiliate(src.make, DEFAULT_AFFILIATES.make),
        n8n_cloud: normalizeAffiliate(src.n8n_cloud || src.n8n, DEFAULT_AFFILIATES.n8n_cloud),
        hostinger_vps: normalizeAffiliate(src.hostinger_vps || src.hostinger, DEFAULT_AFFILIATES.hostinger_vps)
      };
    } catch (_) {
      // Keep defaults on file:// preview
    }
  }

  function fmtMoney(n) {
    return "$" + n.toLocaleString("en-US", {
      minimumFractionDigits: n % 1 === 0 ? 0 : 2,
      maximumFractionDigits: 2
    });
  }

  function fmtInt(n) {
    return Math.round(n).toLocaleString("en-US");
  }

  function calcMake(creditsPerMonth, billing) {
    const tier = PRICING.makeCore.find((t) => creditsPerMonth <= t.credits);
    if (!tier) {
      const blocks = Math.ceil(creditsPerMonth / 1000000);
      const mo = (billing === "annual" ? 749 : 881) * blocks;
      return {
        tierLabel: `Pro ${fmtInt(blocks * 1000000)} credits (est.)`,
        monthly: mo,
        year1: mo * 12,
        year2: mo * 12,
        tierJumpWarning: true,
        utilizationPct: Math.round((creditsPerMonth / (blocks * 1000000)) * 100),
        notes: [
          `Needs ${fmtInt(creditsPerMonth)} credits/mo (1 step ≈ 1 credit).`,
          "Above 300k credits/mo, Make requires the Pro tier or Enterprise quote."
        ]
      };
    }

    const mo = billing === "annual" ? tier.annualMo : tier.monthlyMo;
    const prevIdx = PRICING.makeCore.indexOf(tier) - 1;
    const prevTier = prevIdx >= 0 ? PRICING.makeCore[prevIdx] : null;
    const overPrevBy = prevTier ? creditsPerMonth - prevTier.credits : 0;
    const tierJumpWarning = Boolean(
      prevTier &&
      prevTier.credits >= 10000 &&
      overPrevBy > 0 &&
      overPrevBy <= (tier.credits - prevTier.credits) * 0.4
    );

    const notes = [
      `Needs ${fmtInt(creditsPerMonth)} credits/mo → ${tier.label}.`,
      tier.credits === 1000
        ? "Free plan caps at 2 active scenarios & 15-min polling interval."
        : "Standard modules use 1 credit each; Make AI steps can cost extra."
    ];

    if (tierJumpWarning && prevTier) {
      const prevMo = billing === "annual" ? prevTier.annualMo : prevTier.monthlyMo;
      notes.push(
        `Tier-jump trap: crossing ${fmtInt(prevTier.credits)} jumps from ${fmtMoney(prevMo)}/mo to ${fmtMoney(mo)}/mo.`
      );
    }

    return {
      tierLabel: tier.label,
      monthly: mo,
      year1: mo * 12,
      year2: mo * 12,
      tierJumpWarning,
      prevTier,
      utilizationPct: Math.min(100, Math.round((creditsPerMonth / tier.credits) * 100)),
      notes
    };
  }

  function calcN8nCloud(executionsPerMonth, billing) {
    const tier = PRICING.n8nCloud.find((t) => executionsPerMonth <= t.executions);
    if (!tier) {
      const mo = billing === "annual" ? 800 : 960;
      return {
        tierLabel: "Exceeds Pro 50k (Business / Custom)",
        monthly: mo,
        year1: mo * 12,
        year2: mo * 12,
        exceedsCloudPro: true,
        notes: [
          `${fmtInt(executionsPerMonth)} runs/mo exceeds n8n Cloud Pro's 50,000 cap.`,
          "Next official tier is Business ($800/mo annual, self-hosted).",
          "Self-hosting Community Edition on a VPS avoids this cliff."
        ]
      };
    }

    const mo = billing === "annual" ? tier.annualMo : tier.monthlyMo;
    return {
      tierLabel: tier.label,
      monthly: mo,
      year1: mo * 12,
      year2: mo * 12,
      exceedsCloudPro: false,
      notes: [
        `Billed per workflow run (${fmtInt(executionsPerMonth)} runs/mo) — extra nodes are free.`,
        "Managed hosting, automatic updates, zero server maintenance."
      ]
    };
  }

  function calcHostingerVps(executionsPerMonth, billing) {
    const tier = PRICING.hostingerVps.find((t) => executionsPerMonth <= t.maxExecutions);
    const introMo = billing === "annual" ? tier.introMo : tier.monthlyMo;
    const renewalMo = tier.renewalMo;
    return {
      tierLabel: tier.label,
      monthly: introMo,
      renewalMo,
      year1: introMo * 12,
      year2: renewalMo * 12,
      notes: [
        "n8n Community Edition is $0 with unlimited workflows & executions.",
        billing === "annual"
          ? `Intro rate is ${fmtMoney(introMo)}/mo (24-mo prepay), renewing at ${fmtMoney(renewalMo)}/mo.`
          : `Standard renewal benchmark shown at ${fmtMoney(renewalMo)}/mo.`,
        "1-click n8n Docker template; polling runs cost $0 extra."
      ]
    };
  }

  function initCalculator(el) {
    const rootPath = el.dataset.root || "./";
    const params = new URLSearchParams(window.location.search);

    let runs = Number(params.get("runs")) || Number(el.dataset.defaultRuns) || 10000;
    let steps = Number(params.get("steps")) || Number(el.dataset.defaultSteps) || 5;
    let billing = params.get("billing") === "monthly" ? "monthly" : "annual";
    let pollInterval = POLLING_RUNS[params.get("poll")] ? params.get("poll") : "off";
    let pollCount = Math.min(10, Math.max(1, Number(params.get("pollCount")) || 1));

    runs = Math.min(100000, Math.max(500, runs));
    steps = Math.min(40, Math.max(2, steps));

    el.innerHTML = `
      <div class="presets">
        <span class="presets-label">Quick presets:</span>
        <button type="button" class="preset-btn" data-runs="1500" data-steps="5" data-poll="off">Solo Builder (7.5k credits)</button>
        <button type="button" class="preset-btn" data-runs="10000" data-steps="5" data-poll="off">Make 50k Trap (50k credits)</button>
        <button type="button" class="preset-btn" data-runs="1000" data-steps="8" data-poll="5m">5-Min Polling Tax (r/n8n pain point)</button>
        <button type="button" class="preset-btn" data-runs="25000" data-steps="8" data-poll="off">Agency Scale (200k credits)</button>
      </div>

      <div class="controls-grid">
        <div class="control-card">
          <div class="control-head">
            <label for="runsSlider">Base Monthly Workflow Runs</label>
            <span class="control-val" id="runsVal"></span>
          </div>
          <input id="runsSlider" type="range" min="500" max="100000" step="500" value="${runs}">
          <div class="range-meta"><span>500 / mo</span><span>25k</span><span>50k</span><span>100k / mo</span></div>
        </div>

        <div class="control-card">
          <div class="control-head">
            <label for="stepsSlider">Average Steps (Nodes) per Run</label>
            <span class="control-val" id="stepsVal"></span>
          </div>
          <input id="stepsSlider" type="range" min="2" max="40" step="1" value="${steps}">
          <div class="range-meta"><span>2 steps</span><span>10 steps</span><span>20 steps</span><span>40 steps</span></div>
        </div>
      </div>

      <div class="polling-box">
        <div class="polling-top">
          <span class="polling-title">Polling / Schedule Trigger Tax (Idle Checks)</span>
          <div class="polling-controls">
            <select id="pollSelect" aria-label="Polling interval">
              ${Object.entries(POLLING_RUNS)
                .map(([k, v]) => `<option value="${k}" ${k === pollInterval ? "selected" : ""}>${v.label}</option>`)
                .join("")}
            </select>
            <label for="pollCount" style="font-size:0.83rem;color:var(--muted);">Workflows:</label>
            <input id="pollCount" type="number" min="1" max="10" value="${pollCount}" style="width:62px;">
          </div>
        </div>
        <div class="polling-note" id="pollNote"></div>
      </div>

      <div class="toggle-row">
        <div class="workload-summary" id="workloadSummary"></div>
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
          <div class="billing-switch" role="group" aria-label="Billing cycle">
            <button type="button" data-billing="annual" class="${billing === "annual" ? "active" : ""}">Annual / Promo</button>
            <button type="button" data-billing="monthly" class="${billing === "monthly" ? "active" : ""}">Monthly / Renewal</button>
          </div>
          <button type="button" class="share-btn" id="copyLinkBtn">Copy Scenario Link</button>
        </div>
      </div>

      <div class="alert-banner" id="tierAlert"></div>
      <div class="cards-grid" id="cardsGrid"></div>

      <div class="bars-box">
        <div class="bars-head">
          <h3>2-Year Real Total Cost (Year 1 + Year 2 Renewal)</h3>
          <span class="savings-pill" id="savingsPill"></span>
        </div>
        <div id="barsContainer"></div>
      </div>
    `;

    const runsSlider = el.querySelector("#runsSlider");
    const stepsSlider = el.querySelector("#stepsSlider");
    const pollSelect = el.querySelector("#pollSelect");
    const pollCountInput = el.querySelector("#pollCount");
    const pollNote = el.querySelector("#pollNote");
    const runsVal = el.querySelector("#runsVal");
    const stepsVal = el.querySelector("#stepsVal");
    const workloadSummary = el.querySelector("#workloadSummary");
    const tierAlert = el.querySelector("#tierAlert");
    const cardsGrid = el.querySelector("#cardsGrid");
    const barsContainer = el.querySelector("#barsContainer");
    const savingsPill = el.querySelector("#savingsPill");
    const copyLinkBtn = el.querySelector("#copyLinkBtn");

    function render() {
      const pollRuns = POLLING_RUNS[pollInterval].runsPerWorkflow * pollCount;
      const totalRuns = runs + pollRuns;
      // Idle polling checks on Make use ~1 credit per trigger check when nothing new is found (or full steps when triggered); we conservatively count 1 credit per idle poll check + base runs * steps.
      const totalMakeCredits = runs * steps + pollRuns;

      runsVal.textContent = `${fmtInt(runs)} runs/mo`;
      stepsVal.textContent = `${steps} steps`;

      if (pollRuns > 0) {
        pollNote.innerHTML =
          `<strong>Silent polling tax:</strong> ${pollCount} scheduled workflow${pollCount > 1 ? "s" : ""} at ${POLLING_RUNS[pollInterval].label.split(" (")[0]} add <strong>+${fmtInt(pollRuns)} n8n executions/mo</strong> (even on empty checks) and at least <strong>+${fmtInt(pollRuns)} Make check credits/mo</strong>.`;
      } else {
        pollNote.textContent =
          "Enable this if your workflows poll an API, Gmail, or Sheets on a schedule (e.g. every 5 min = 8,640 runs/mo).";
      }

      workloadSummary.innerHTML =
        `Total load = <strong>${fmtInt(totalRuns)} n8n executions/mo</strong> · <strong>${fmtInt(totalMakeCredits)} Make credits/mo</strong> · Verified ${PRICING.lastVerified}`;

      const make = calcMake(totalMakeCredits, billing);
      const n8n = calcN8nCloud(totalRuns, billing);
      const vps = calcHostingerVps(totalRuns, billing);

      const alerts = [];
      if (make.tierJumpWarning && make.prevTier) {
        alerts.push(
          `<strong>Make Tier-Jump Trap:</strong> At ${fmtInt(totalMakeCredits)} credits/mo, you cross Make's ${fmtInt(make.prevTier.credits)} cap and pay for ${make.tierLabel} (${fmtMoney(make.monthly)}/mo), leaving ${100 - make.utilizationPct}% of your paid quota unused.`
        );
      }
      if (pollRuns >= 2500) {
        alerts.push(
          `<strong>Polling Schedule Alert:</strong> Your scheduled checks alone (${fmtInt(pollRuns)} runs/mo) blow past n8n Cloud Starter's 2,500 execution cap. Self-hosting n8n on a VPS makes polling checks $0.`
        );
      }
      if (n8n.exceedsCloudPro) {
        alerts.push(
          `<strong>n8n Cloud Cap:</strong> ${fmtInt(totalRuns)} executions/mo exceeds n8n Cloud Pro's 50,000 limit.`
        );
      }
      if (alerts.length > 0) {
        tierAlert.innerHTML = alerts.join("<br>");
        tierAlert.classList.add("visible");
      } else {
        tierAlert.classList.remove("visible");
      }

      const totals2Yr = [
        { key: "make", name: "Make", total: make.year1 + make.year2, fill: "fill-make" },
        { key: "n8n", name: "n8n Cloud", total: n8n.year1 + n8n.year2, fill: "fill-n8n" },
        { key: "vps", name: "Self-Host n8n (Hostinger VPS)", total: vps.year1 + vps.year2, fill: "fill-vps" }
      ];
      const cheapest = totals2Yr.reduce((a, b) => (a.total < b.total ? a : b));
      const mostExpensive = totals2Yr.reduce((a, b) => (a.total > b.total ? a : b));
      const maxTotal = Math.max(1, mostExpensive.total);
      const twoYearSavings = Math.max(0, mostExpensive.total - cheapest.total);

      savingsPill.textContent =
        twoYearSavings > 0
          ? `Save up to ${fmtMoney(twoYearSavings)} over 2 years with ${cheapest.name}`
          : "All options are evenly priced at this volume";

      const cards = [
        {
          key: "make",
          name: "Make",
          pillClass: "pill-make",
          pillText: cheapest.key === "make" ? "Lowest 2-Yr Cost" : "Per-Step Billing",
          ctaClass: "cta-make",
          aff: affiliates.make,
          data: make,
          renewalLabel: "Year 2 cost (same tier)"
        },
        {
          key: "n8n",
          name: "n8n Cloud",
          pillClass: "pill-n8n",
          pillText: cheapest.key === "n8n" ? "Lowest 2-Yr Cost" : "Managed Per-Run",
          ctaClass: "cta-n8n",
          aff: affiliates.n8n_cloud,
          data: n8n,
          renewalLabel: "Year 2 cost (same tier)"
        },
        {
          key: "vps",
          name: "Self-Host n8n (VPS)",
          pillClass: "pill-vps",
          pillText: cheapest.key === "vps" ? "Lowest 2-Yr Cost" : "Unlimited Runs",
          ctaClass: "cta-vps",
          aff: affiliates.hostinger_vps,
          data: vps,
          renewalLabel: `Year 2+ renewal (${fmtMoney(vps.renewalMo)}/mo)`
        }
      ];

      cardsGrid.innerHTML = cards
        .map((c) => {
          const isWinner = cheapest.key === c.key;
          const total2 = c.data.year1 + c.data.year2;
          return `
            <article class="plan-card ${isWinner ? "winner" : ""}">
              <div>
                <div class="plan-top">
                  <h2 class="plan-name">${c.name}</h2>
                  <span class="pill ${isWinner ? "pill-winner" : c.pillClass}">${c.pillText}</span>
                </div>
                <div class="plan-tier">${c.data.tierLabel}</div>
                <div class="price-row">
                  <span class="price-big">${fmtMoney(c.data.monthly)}</span>
                  <span class="price-unit">/ mo</span>
                </div>
                <div class="cost-breakdown">
                  <div class="cost-line"><span>Year 1 total</span><strong>${fmtMoney(c.data.year1)}</strong></div>
                  <div class="cost-line ${c.key === "vps" ? "renewal" : ""}"><span>${c.renewalLabel}</span><strong>${fmtMoney(c.data.year2)}</strong></div>
                  <div class="cost-line"><span>2-Year real total</span><strong>${fmtMoney(total2)}</strong></div>
                </div>
                <ul class="plan-notes">
                  ${c.data.notes.map((n) => `<li>${n}</li>`).join("")}
                </ul>
              </div>
              <div>
                <a class="cta-btn ${c.ctaClass}" href="${c.aff.url}" target="_blank" rel="noopener sponsored nofollow">${c.aff.cta}</a>
                <span class="cta-sub">${c.aff.sub || ""}</span>
              </div>
            </article>
          `;
        })
        .join("");

      barsContainer.innerHTML = totals2Yr
        .map((b) => {
          const pct = Math.max(4, Math.round((b.total / maxTotal) * 100));
          return `
            <div class="bar-row">
              <div class="bar-meta">
                <span>${b.name}</span>
                <strong>${fmtMoney(b.total)} / 2 yrs</strong>
              </div>
              <div class="bar-track">
                <div class="bar-fill ${b.fill}" style="width:${pct}%"></div>
              </div>
            </div>
          `;
        })
        .join("");

      el.querySelectorAll(".preset-btn").forEach((btn) => {
        const match =
          Number(btn.dataset.runs) === runs &&
          Number(btn.dataset.steps) === steps &&
          (btn.dataset.poll || "off") === pollInterval;
        btn.classList.toggle("active", match);
      });
    }

    runsSlider.addEventListener("input", () => { runs = Number(runsSlider.value); render(); });
    stepsSlider.addEventListener("input", () => { steps = Number(stepsSlider.value); render(); });
    pollSelect.addEventListener("change", () => { pollInterval = pollSelect.value; render(); });
    pollCountInput.addEventListener("input", () => {
      pollCount = Math.min(10, Math.max(1, Number(pollCountInput.value) || 1));
      render();
    });

    el.querySelectorAll(".preset-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        runs = Number(btn.dataset.runs);
        steps = Number(btn.dataset.steps);
        pollInterval = btn.dataset.poll || "off";
        pollCount = 1;
        runsSlider.value = String(runs);
        stepsSlider.value = String(steps);
        pollSelect.value = pollInterval;
        pollCountInput.value = "1";
        render();
      });
    });

    el.querySelectorAll(".billing-switch button").forEach((btn) => {
      btn.addEventListener("click", () => {
        billing = btn.dataset.billing;
        el.querySelectorAll(".billing-switch button").forEach((b) => b.classList.toggle("active", b === btn));
        render();
      });
    });

    copyLinkBtn.addEventListener("click", async () => {
      const u = new URL(window.location.href);
      u.searchParams.set("runs", String(runs));
      u.searchParams.set("steps", String(steps));
      u.searchParams.set("billing", billing);
      if (pollInterval !== "off") {
        u.searchParams.set("poll", pollInterval);
        u.searchParams.set("pollCount", String(pollCount));
      } else {
        u.searchParams.delete("poll");
        u.searchParams.delete("pollCount");
      }
      try {
        await navigator.clipboard.writeText(u.toString());
        copyLinkBtn.textContent = "Copied!";
        setTimeout(() => { copyLinkBtn.textContent = "Copy Scenario Link"; }, 1800);
      } catch (_) {
        window.history.replaceState({}, "", u.toString());
        copyLinkBtn.textContent = "URL Updated";
        setTimeout(() => { copyLinkBtn.textContent = "Copy Scenario Link"; }, 1800);
      }
    });

    loadAffiliates(rootPath).finally(render);
  }

  document.addEventListener("DOMContentLoaded", () => {
    document.querySelectorAll("[data-automation-calculator]").forEach(initCalculator);
  });
})();
