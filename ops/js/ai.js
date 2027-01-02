/* Auditable assist — rules first. Any AI output is logged, scored, and held for human approval. */
(function (root) {
  'use strict';

  function exceptions(loads, drivers, carriers) {
    if (root.FGFraud) return FGFraud.flags(loads, drivers, carriers);
    return [];
  }

  async function logOutput(store, vault, entry) {
    var row = {
      id: 'AI-' + Date.now().toString(16),
      at: new Date().toISOString(),
      source: entry.source || 'rules',
      kind: entry.kind || 'assist',
      confidence: entry.confidence == null ? 0 : Number(entry.confidence),
      text: entry.text || '',
      proposedAction: entry.proposedAction || null,
      model: entry.model || null,
      promptHash: entry.promptHash || null,
      fields: entry.fields || null,
      corrections: [],
      approved: false,
      approvedBy: null,
      approvedAt: null
    };
    await store.put('ai', row.id, row);
    if (vault) {
      await vault.appendAudit({
        actor: entry.actor || 'system',
        role: entry.role || 'owner',
        action: 'ai.log',
        ref: row.id,
        detail: { kind: row.kind, confidence: row.confidence, source: row.source, model: row.model, promptHash: row.promptHash }
      });
    }
    return row;
  }

  async function approve(store, vault, id, actor) {
    var row = await store.get('ai', id);
    if (!row) throw new Error('AI log entry not found.');
    row.approved = true;
    row.approvedBy = actor || 'owner';
    row.approvedAt = new Date().toISOString();
    await store.put('ai', id, row);
    if (vault) {
      await vault.appendAudit({
        actor: actor || 'owner',
        role: 'owner',
        action: 'ai.approve',
        ref: id,
        detail: { proposedAction: row.proposedAction }
      });
    }
    return row;
  }

  async function correct(store, vault, id, field, value, actor) {
    var row = await store.get('ai', id);
    if (!row) throw new Error('AI log entry not found.');
    row.corrections = row.corrections || [];
    row.corrections.push({ field: field, value: value, at: new Date().toISOString(), by: actor || 'owner' });
    row.approved = false;
    await store.put('ai', id, row);
    if (vault) {
      await vault.appendAudit({ actor: actor || 'owner', role: 'owner', action: 'ai.correct', ref: id, detail: { field: field } });
    }
    return row;
  }

  var api = { exceptions: exceptions, logOutput: logOutput, approve: approve, correct: correct };
  root.FGAi = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : (typeof global !== 'undefined' ? global : this));
