import crypto from 'node:crypto';

export class AlertEngine {
  constructor(getSettings) {
    this.getSettings = getSettings;
    this.streak = 0;
    this.lastSequence = 0;
    this.lastAlertAt = 0;
  }

  reset() {
    this.streak = 0;
    this.lastSequence = 0;
  }

  evaluate(analysis, now = Date.now()) {
    if (analysis.isDemo || analysis.sequence < this.lastSequence) {
      return { triggered: false, pending: this.streak, reason: 'ignored' };
    }
    this.lastSequence = analysis.sequence;

    const settings = this.getSettings();
    const qualifies = analysis.action === 'SELL' && analysis.sellScore >= settings.sellThreshold;
    if (!qualifies) {
      this.streak = 0;
      return { triggered: false, pending: 0, reason: 'not_qualified' };
    }

    this.streak += 1;
    if (this.streak < settings.confirmationsRequired) {
      return { triggered: false, pending: this.streak, reason: 'confirmation_needed' };
    }

    const cooldownMs = settings.cooldownMinutes * 60_000;
    if (now - this.lastAlertAt < cooldownMs) {
      return { triggered: false, pending: this.streak, reason: 'cooldown' };
    }

    this.lastAlertAt = now;
    this.streak = 0;
    return {
      triggered: true,
      pending: 0,
      alert: {
        id: crypto.randomUUID(),
        createdAt: new Date(now).toISOString(),
        title: 'Potential Bitcoin exit signal',
        message: analysis.headline,
        summary: analysis.summary,
        price: analysis.price,
        sellScore: analysis.sellScore,
        confidence: analysis.confidence,
        analysisId: analysis.id,
        read: false,
      },
    };
  }
}
