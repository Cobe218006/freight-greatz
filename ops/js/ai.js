/* Auditable assist — rules first. Any AI output is logged, scored, and held for human approval. */
(function (root) {
  'use strict';

  function exceptions(loads, drivers) {
    var flags = [];
    (loads || []).forEach(function (l) {
      if (l.status === 'delivered' && !l.podSealed) {
        flags.push({ id: 'EX-POD-' + l.id, loadId: l.id, kind: 'missing_pod', confidence: 0.95, source: 'rules', text: 'Delivered load has no sealed POD.', action: 'Hold invoice until POD is sealed.' });
      }
      if (l.weightLb && l.podWeightLb && Number(l.weightLb) !== Number(l.podWeightLb)) {
        flags.push({ id: 'EX-WT-' + l.id, loadId: l.id, kind: 'weight_mismatch', confidence: 0.9, source: 'rules', text: 'POD weight does not match the load weight.', action: 'Human review before billing.' });
      }
      if (!l.bolNumber) {
        flags.push({ id: 'EX-BOL-' + l.id, loadId: l.id, kind: 'missing_bol', confidence: 0.99, source: 'rules', text: 'BOL number is missing.', action: 'Do not dispatch until a BOL is recorded.' });
      }
    });
    (drivers || []).forEach(function (d) {
      var days = root.FGDispatch ? FGDispatch.daysUntil(d.insuranceExpires) : null;
      if (days != null && days < 0) {
        flags.push({ id: 'EX-INS-' + d.id, kind: 'insurance_lapse', confidence: 0.99, source: 'rules', text: d.name + ' insurance is expired.', action: 'Block assignment until a current certificate is on file.' });
      }
    });
    return flags;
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
        detail: { kind: row.kind, confidence: row.confidence, source: row.source }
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

  var api = { exceptions: exceptions, logOutput: logOutput, approve: approve };
  root.FGAi = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : (typeof global !== 'undefined' ? global : this));
