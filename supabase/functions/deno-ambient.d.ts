declare module "https://esm.sh/stripe@14?target=deno" {
  export default class Stripe {
    constructor(key: string, opts?: Record<string, unknown>);
    checkout: { sessions: { create: (params: any) => Promise<any> } };
    webhooks: { constructEventAsync: (...args: any[]) => Promise<any> };
  }
  namespace Stripe {
    export type Event = { type: string; data: { object: any } };
    export namespace Checkout {
      export type Session = { id: string; metadata?: Record<string, string> };
    }
  }
}

declare module "https://esm.sh/@supabase/supabase-js@2" {
  export function createClient(url: string, key: string, opts?: any): any;
}

declare const Deno: {
  env: { get(name: string): string | undefined };
  serve(handler: (req: Request) => Response | Promise<Response>): void;
};
