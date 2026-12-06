import {int} from "../types/number";
import {InstanceDetailResponse} from "./instance-detail.response";
import {InstanceStatus} from "../types/instance-status";

export class NormalizedInstanceDetailResponse {
  constructor(
    public id: int,
    public domain: string,
    public software: string,
    public version: string | null,
    public claimed: int,
    public openRegistrations: boolean,
    public emailVerify: boolean | null,
    public approvals: int,
    public endorsements: int,
    public censureReasons: string[],
    public unmergedCensureReasons: string[],
    public censuresEvidence: string,
    public hesitationReasons: string[],
    public unmergedHesitationReasons: string[],
    public hesitationsEvidence: string,
    public endorsementReasons: string[],
    public unmergedEndorsementReasons: string[],
    public sysadmins: int | null,
    public moderators: int | null,
    public state: InstanceStatus,
    public rebuttal: string | null,
    public guarantor?: string | null,
  ) {
  }

  public static fromInstanceDetail(detail: InstanceDetailResponse): NormalizedInstanceDetailResponse {
    let censureReasons: string[] = [];
    let unmergedCensureReasons: string[] = [];
    let hesitationReasons: string[] = [];
    let unmergedHesitationReasons: string[] = []
    let endorsementReasons: string[] = [];
    let unmergedEndorsementReasons: string[] = [];

    if (detail.censure_reasons) {
      [censureReasons, unmergedCensureReasons] = this.getReasons(detail.censure_reasons);
    }
    if (detail.hesitation_reasons) {
      [hesitationReasons, unmergedHesitationReasons] = this.getReasons(detail.hesitation_reasons);
    }
    if (detail.endorsement_reasons) {
      [endorsementReasons, unmergedEndorsementReasons] = this.getReasons(detail.endorsement_reasons);
    }

    return new NormalizedInstanceDetailResponse(
      detail.id,
      detail.domain,
      detail.software,
      detail.version,
      detail.claimed,
      detail.open_registrations,
      detail.email_verify,
      detail.approvals,
      detail.endorsements,
      censureReasons,
      unmergedCensureReasons,
      detail.censure_evidence?.join(', ') ?? '',
      hesitationReasons,
      unmergedHesitationReasons,
      detail.hesitation_evidence?.join(', ') ?? '',
      endorsementReasons,
      unmergedEndorsementReasons,
      detail.sysadmins,
      detail.moderators,
      detail.state,
      detail.rebuttal === undefined || detail.rebuttal === null || !detail.rebuttal.length ? null : detail.rebuttal.join(', '),
      detail.guarantor,
    );
  }

  private static getReasons(source: string[]): [string[], string[]] {
    const allReasons: string[] = [];
    for (const reasonCsv of source) {
      for (const reason of reasonCsv.split(',')) {
        allReasons.push(reason.trim().toLowerCase());
      }
    }

    const reasonCounts = new Map<string, number>();
    for (const reason of allReasons) {
      reasonCounts.set(reason, (reasonCounts.get(reason) ?? 0) + 1);
    }

    const merged: string[] = [];
    for (const [reason, count] of reasonCounts) {
      merged.push(count > 1 ? `${reason} (${count}x)` : reason);
    }

    return [merged, allReasons];
  }
}
