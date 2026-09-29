// Response types. Hand-written until D5 (openapi-typescript) is decided in P1.

export type Me = {
  userId: string;
  name: string;
  teamCode: string;
  teamName: string;
  isAdmin: boolean;
};
