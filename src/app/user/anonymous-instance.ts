import {Instance} from "./instance";

export class AnonymousInstance implements Instance {
  public readonly anonymous = true as const;
  public readonly name = 'anonymous' as const;
  public readonly apiKey: null = null;
}
