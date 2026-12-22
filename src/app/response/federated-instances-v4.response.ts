/**
 * Paginated reply of GET /api/v4/federated_instances on Lemmy 1.0. Only the fields the
 * synchronize page reads are listed here.
 */
export interface FederatedInstanceV4View {
  instance: {
    domain: string;
  };
}

export interface GetFederatedInstancesV4Response {
  items: FederatedInstanceV4View[];
  next_page: string | null;
  prev_page: string | null;
}
