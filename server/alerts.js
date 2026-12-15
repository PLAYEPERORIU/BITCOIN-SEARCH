import crypto from 'node:crypto';

export class AlertEngine {
  constructor(getSettings) {
    this.getSettings = getSettings;
    this.streak = 0;
    this.streakSide = null;
    this.lastSequence = 0;
    this.lastAlertAt = { BUY: 0, SELL: 0 };
  }

  reset() {
    this.streak = 0;
    this.streakSide = null;
    this.lastSequence = 0;
  }

  evaluate(analysis, now = Date.now()) {
    if (analysis.isDemo || analysis.sequence <= this.lastSequence) {
      return { triggered: false, pending: this.streak, side: this.streakSide, reason: 'ignored' };
    }
    this.lastSequence = analysis.sequence;

    const settings = this.getSettings();
    const side = analysis.action === 'BUY' || analysis.action === 'SELL' ? analysis.action : null;
    const score = side === 'BUY' ? analysis.buyScore : side === 'SELL' ? analysis.sellScore : 0;
    const threshold = side === 'BUY' ? settings.buyThreshold : settings.sellThreshold;
    const qualifies = Boolean(side) && score >= threshold;

    if (!qualifies) {
      this.streak = 0;
      this.streakSide = null;
      return { triggered: false, pending: 0, side: null, reason: 'not_qualified' };
    }

    if (this.streakSide === side) this.streak += 1;
    else {
      this.streakSide = side;
      this.streak = 1;
    }

    if (this.streak < settings.confirmationsRequired) {
      return { triggered: false, pending: this.streak, side, reason: 'confirmation_needed' };
    }

    const cooldownMs = settings.cooldownMinutes * 60_000;
    if (now - this.lastAlertAt[side] < cooldownMs) {
      this.streak = 0;
      this.streakSide = null;
      return { triggered: false, pending: 0, side: null, reason: 'cooldown' };
    }

    this.lastAlertAt[side] = now;
    this.streak = 0;
    this.streakSide = null;
    const isBuy = side === 'BUY';
    return {
      triggered: true,
      pending: 0,
      side,
      alert: {
        id: crypto.randomUUID(),
        side,
        createdAt: new Date(now).toISOString(),
        title: isBuy ? 'Potential Bitcoin entry signal' : 'Potential Bitcoin exit signal',
        message: analysis.headline,
        summary: analysis.summary,
        price: analysis.price,
        score,
        buyScore: analysis.buyScore,
        sellScore: analysis.sellScore,
        confidence: analysis.confidence,
        analysisId: analysis.id,
        read: false,
      },
    };
  }
}
