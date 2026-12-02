declare module "@clerk/backend" {
  export function createClerkClient(options: { secretKey: string }): {
    users: {
      getUser(userId: string): Promise<{
        emailAddresses: { id: string; emailAddress: string }[];
        primaryEmailAddressId: string | null;
        fullName: string | null;
        firstName: string | null;
        lastName: string | null;
        unsafeMetadata?: Record<string, unknown>;
      }>;
    };
  };
  export function verifyToken(
    token: string,
    options: {
      secretKey?: string;
      jwtKey?: string;
      authorizedParties?: string[];
    },
  ): Promise<{ sub?: string }>;
}
