import { render, screen } from '@testing-library/react';
import App from './App';

// No session: the app must show the login screen and no data UI.
vi.mock('./lib/auth', () => ({
  getSession: () => null,
  onSessionChange: () => () => undefined,
}));
vi.mock('./lib/api', () => ({
  isHttpError: () => false,
  configuredLegalEntityId: '',
  authApi: {
    restore: vi.fn().mockResolvedValue(null),
    logout: vi.fn().mockResolvedValue(undefined),
    login: vi.fn(), enrollTotp: vi.fn(), verifyTotp: vi.fn(),
  },
  api: { legalEntities: vi.fn(), projects: vi.fn() },
}));

describe('route protection', () => {
  it('shows the login screen and no data before sign-in', async () => {
    render(<App />);
    expect(await screen.findByText('تسجيل الدخول')).toBeInTheDocument();
    expect(screen.getByLabelText(/البريد الإلكتروني/)).toBeInTheDocument();
    expect(screen.getByLabelText(/كلمة السر/)).toBeInTheDocument();
    expect(screen.getByLabelText(/معرّف الكيان القانوني/)).toBeInTheDocument();
    expect(screen.queryByText('المشروعات')).not.toBeInTheDocument();
  });
});
