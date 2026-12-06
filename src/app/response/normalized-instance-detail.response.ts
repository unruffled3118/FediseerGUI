import {int} from "../types/number";
import {InstanceDetailResponse} from "./instance-detail.response";
import {InstanceStatus} from "../types/instance-status";

export interface NormalizedInstanceDetailData {
  id: int;
  domain: string;
  software: string;
  version: string | null;
  claimed: int;
  openRegistrations: boolean;
  emailVerify: boolean | null;
  approvals: int;
  endorsements: int;
  censureReasons: string[];
  unmergedCensureReasons: string[];
  censuresEvidence: string;
  hesitationReasons: string[];
  unmergedHesitationReasons: string[];
  hesitationsEvidence: string;
  endorsementReasons: string[];
  unmergedEndorsementReasons: string[];
  sysadmins: int | null;
  moderators: int | null;
  state: InstanceStatus;
  rebuttal: string | null;
  guarantor?: string | null;
}

export class NormalizedInstanceDetailResponse {
  public id!: int;
  public domain!: string;
  public software!: string;
  public version!: string | null;
  public claimed!: int;
  public openRegistrations!: boolean;
  public emailVerify!: boolean | null;
  public approvals!: int;
  public endorsements!: int;
  public censureReasons!: string[];
  public unmergedCensureReasons!: string[];
  public censuresEvidence!: string;
  public hesitationReasons!: string[];
  public unmergedHesitationReasons!: string[];
  public hesitationsEvidence!: string;
  public endorsementReasons!: string[];
  public unmergedEndorsementReasons!: string[];
  public sysadmins!: int | null;
  public moderators!: int | null;
  public state!: InstanceStatus;
  public rebuttal!: string | null;
  public guarantor?: string | null;

  constructor(data: NormalizedInstanceDetailData) {
    Object.assign(this, data);
  }

  public static fromInstanceDetail(detail: InstanceDetailResponse): NormalizedInstanceDetailResponse {
    let censureReasons: string[] = [];
    let unmergedCensureReasons: string[] = [];
    let hesitationReasons: string[] = [];
    let unmergedHesitationReasons: string[] = [];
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

    return new NormalizedInstanceDetailResponse({
      id: detail.id,
      domain: detail.domain,
      software: detail.software,
      version: detail.version,
      claimed: detail.claimed,
      openRegistrations: detail.open_registrations,
      emailVerify: detail.email_verify,
      approvals: detail.approvals,
      endorsements: detail.endorsements,
      censureReasons: censureReasons,
      unmergedCensureReasons: unmergedCensureReasons,
      censuresEvidence: detail.censure_evidence?.join(', ') ?? '',
      hesitationReasons: hesitationReasons,
      unmergedHesitationReasons: unmergedHesitationReasons,
      hesitationsEvidence: detail.hesitation_evidence?.join(', ') ?? '',
      endorsementReasons: endorsementReasons,
      unmergedEndorsementReasons: unmergedEndorsementReasons,
      sysadmins: detail.sysadmins,
      moderators: detail.moderators,
      state: detail.state,
      rebuttal: detail.rebuttal === undefined || detail.rebuttal === null || !detail.rebuttal.length ? null : detail.rebuttal.join(', '),
      guarantor: detail.guarantor,
    });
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
