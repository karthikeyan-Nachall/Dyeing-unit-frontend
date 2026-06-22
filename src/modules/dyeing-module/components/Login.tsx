import { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { LogIn, AlertCircle, Eye, EyeOff } from 'lucide-react';
import { useCompanySettings } from '@/contexts/CompanySettingsContext';
import { companyCopyrightText, resolveCompanyAssetUrl } from '@/utils/companyBranding';

export function Login() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const { login } = useAuth();
  const { settings } = useCompanySettings();
  const logoSrc = resolveCompanyAssetUrl(settings.logoUrl);
  const navigate = useNavigate();
  const location = useLocation();

  // Get the page the user was trying to access, or default to '/'
  const from = (location.state as { from?: string })?.from || '/';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    try {
      const success = await login(username, password);

      if (success) {
        // After successful login, get the user role and redirect accordingly
        const storedUser = localStorage.getItem('dyeing_user');
        if (storedUser) {
          try {
            const userData = JSON.parse(storedUser);
            // Dynamic redirect based on permissions
            let redirectTo = from;
            
            if (from === '/') {
              if (userData.role === 'data_entry') {
                redirectTo = '/dyeing';
              } else if (userData.role === 'admin') {
                redirectTo = '/';
              } else {
                // Find first available module for custom roles
                const perms = userData.permissions || {};
                if (perms['DyeingOverview']?.read) redirectTo = '/';
                else if (perms['Orders']?.read) redirectTo = '/orders';
                else if (perms['Masters']?.read) redirectTo = '/customers';
                else if (perms['Lab']?.read) redirectTo = '/chemical-usage';
                else if (perms['RateCalculator']?.read) redirectTo = '/rate-calculator';
              }
            }
            
            navigate(redirectTo, { replace: true });
          } catch (error) {
            // Fallback to default route
            navigate(from, { replace: true });
          }
        } else {
          navigate(from, { replace: true });
        }
      } else {
        setError('Invalid username or password');
      }
    } catch (err) {
      setError('An error occurred during login. Please try again.');
      console.error('Login error:', err);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-[#f1f7f6] to-[#93e4c1] px-4" >
      <div className="w-full max-w-md">
        <div className="bg-white rounded-2xl shadow-xl p-10" style={{ padding: '30px' }}>
          {/* Header */}
          <div className="text-center mb-8" >
            <div className="inline-flex items-center justify-center w-16 h-16 bg-[#118a7e] rounded-full mb-4 overflow-hidden" style={{ marginBottom: '20px' }}>
              {logoSrc ? (
                <img src={logoSrc} alt="" className="w-full h-full object-contain p-1 bg-white" />
              ) : (
                <LogIn className="w-8 h-8 text-white" />
              )}
            </div>
            <h1 className="text-3xl font-bold text-gray-900 mb-2" style={{ marginBottom: '20px' }}>
              {settings.companyName}
            </h1>
            <p className="text-gray-600" style={{ marginBottom: '20px' }} >
              {settings.tagline ? `Sign in to ${settings.tagline}` : 'Sign in to access'}
            </p>
          </div>

          {/* Login Form */}
          <form onSubmit={handleSubmit} className="space-y-8">
            {error && (
              <div className="flex items-center gap-2 p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-700 text-sm">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="space-y-3" style={{ marginBottom: '20px' }}>
              <Label htmlFor="username" style={{ fontSize: '15px' }}>Username</Label>
              <Input
                id="username"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Enter your username"
                required
                autoFocus
                disabled={isLoading}
                className="w-full"
                style={{ margin: '15px 0px', padding: '5px 10px', height: '40px', fontSize: '15px' }}
              />
            </div>

            <div className="space-y-3" style={{ marginBottom: '20px' }}>
              <Label htmlFor="password" style={{ fontSize: '15px' }}>Password</Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  required
                  disabled={isLoading}
                  className="w-full pr-10"
                  style={{ margin: '15px 0px', padding: '5px 10px', height: '40px', fontSize: '15px' }}

                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  disabled={isLoading}
                  className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-500 hover:text-gray-700 focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? (
                    <EyeOff className="w-5 h-5" />
                  ) : (
                    <Eye className="w-5 h-5" />
                  )}
                </button>
              </div>
            </div>

            <Button
              type="submit"
              className="w-full bg-[#118a7e] hover:bg-[#1f6f78]"
              disabled={isLoading}
              style={{ height: '35px', margin: '15px 0px' }}
            >
              {isLoading ? (
                <>
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  Signing in...
                </>
              ) : (
                <>
                  <LogIn className="w-4 h-4" />
                  Sign In
                </>
              )}
            </Button>
          </form>
        </div>

        {/* Footer */}
        <p className="text-center text-sm text-gray-500 mt-10" style={{ margin: '15px 0px' }}>
          {companyCopyrightText(settings)}
        </p>
      </div>
    </div>
  );
}

