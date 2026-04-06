// Kakao SDK 전역 타입 선언
interface Window {
  Kakao: {
    init(key: string): void;
    isInitialized(): boolean;
    Auth: {
      login(options: {
        success: () => void;
        fail: (error: unknown) => void;
      }): void;
      getAccessToken(): string;
      logout(): void;
    };
  };
}
