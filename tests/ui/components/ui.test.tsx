import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Text } from 'react-native';

import {
  Button,
  ConfirmProvider,
  EmptyState,
  ErrorState,
  LoadingState,
  ProgressBar,
  Sheet,
  TextField,
  ToastProvider,
  useConfirm,
  useToast,
} from '@/components/ui';
import { ThemeProvider } from '@/theme';

import { renderWithProviders } from '../../utils/render';

const wrap = (ui: React.ReactElement) => renderWithProviders(ui);

describe('Button', () => {
  it('runs onPress', async () => {
    const onPress = jest.fn();
    await wrap(<Button label="حفظ" onPress={onPress} />);
    await fireEvent.press(screen.getByRole('button', { name: 'حفظ' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('ignores presses while disabled', async () => {
    const onPress = jest.fn();
    await wrap(<Button label="حفظ" onPress={onPress} disabled />);
    const button = screen.getByRole('button', { name: 'حفظ' });
    expect(button).toBeDisabled();
    await fireEvent.press(button);
    expect(onPress).not.toHaveBeenCalled();
  });

  it('shows it is busy and ignores presses while loading', async () => {
    const onPress = jest.fn();
    await wrap(<Button label="حفظ" onPress={onPress} loading />);
    const button = screen.getByRole('button', { name: 'حفظ' });
    expect(button).toBeBusy();
    expect(button).toBeDisabled();
    await fireEvent.press(button);
    expect(onPress).not.toHaveBeenCalled();
  });
});

describe('TextField', () => {
  it('is found by its label and reports typing', async () => {
    const onChangeText = jest.fn();
    await wrap(<TextField label="البريد الإلكتروني" value="" onChangeText={onChangeText} />);
    await fireEvent.changeText(screen.getByLabelText('البريد الإلكتروني'), 'a@b.c');
    expect(onChangeText).toHaveBeenCalledWith('a@b.c');
  });

  it('shows the error instead of the hint', async () => {
    await wrap(<TextField label="الاسم" value="" hint="كما في البطاقة" error="الاسم مطلوب" />);
    expect(screen.getByText('الاسم مطلوب')).toBeOnTheScreen();
    expect(screen.queryByText('كما في البطاقة')).toBeNull();
  });

  it('shows the hint when there is no error', async () => {
    await wrap(<TextField label="الاسم" value="" hint="كما في البطاقة" />);
    expect(screen.getByText('كما في البطاقة')).toBeOnTheScreen();
  });

  it('lets a password be shown and hidden', async () => {
    await wrap(<TextField label="كلمة المرور" value="secret" secure />);
    const input = screen.getByLabelText('كلمة المرور');
    expect(input.props.secureTextEntry).toBe(true);
    await fireEvent.press(screen.getByRole('button', { name: 'إظهار كلمة المرور' }));
    expect(screen.getByLabelText('كلمة المرور').props.secureTextEntry).toBe(false);
    await fireEvent.press(screen.getByRole('button', { name: 'إخفاء كلمة المرور' }));
    expect(screen.getByLabelText('كلمة المرور').props.secureTextEntry).toBe(true);
  });
});

describe('states', () => {
  it('EmptyState shows its title and hint', async () => {
    await wrap(<EmptyState title="لا توجد ملفات" hint="ارفع أول ملف من زر الإضافة" />);
    expect(screen.getByText('لا توجد ملفات')).toBeOnTheScreen();
    expect(screen.getByText('ارفع أول ملف من زر الإضافة')).toBeOnTheScreen();
  });

  it('ErrorState shows the message and retries', async () => {
    const onRetry = jest.fn();
    await wrap(<ErrorState message="لا يوجد اتصال بالإنترنت." onRetry={onRetry} />);
    expect(screen.getByText('لا يوجد اتصال بالإنترنت.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'إعادة المحاولة' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('ErrorState has no retry button without onRetry', async () => {
    await wrap(<ErrorState message="خطأ" />);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('LoadingState announces what is loading', async () => {
    await wrap(<LoadingState label="جارٍ تحميل الملفات" />);
    expect(screen.getByText('جارٍ تحميل الملفات')).toBeOnTheScreen();
  });
});

describe('ProgressBar', () => {
  it('reports its value as a percentage and offers cancel', async () => {
    const onCancel = jest.fn();
    await wrap(<ProgressBar label="رفع الملف" fraction={0.42} onCancel={onCancel} />);
    expect(screen.getByRole('progressbar', { name: 'رفع الملف' })).toHaveAccessibilityValue({ now: 42, min: 0, max: 100 });
    expect(screen.getByText('42%')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'إلغاء' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('keeps the value between 0 and 100', async () => {
    await wrap(<ProgressBar label="رفع" fraction={1.7} />);
    expect(screen.getByRole('progressbar', { name: 'رفع' })).toHaveAccessibilityValue({ now: 100 });
  });
});

describe('Sheet', () => {
  it('shows its content only while open, and closes from the close button', async () => {
    const onClose = jest.fn();
    const { rerender } = await wrap(
      <Sheet visible={false} title="خيارات" onClose={onClose}>
        <Text>محتوى</Text>
      </Sheet>,
    );
    expect(screen.queryByText('محتوى')).toBeNull();
    await rerender(
      <ThemeProvider>
        <Sheet visible title="خيارات" onClose={onClose}>
          <Text>محتوى</Text>
        </Sheet>
      </ThemeProvider>,
    );
    expect(screen.getByText('محتوى')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'إغلاق' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('confirm dialog', () => {
  function Asker({ onAnswer }: { onAnswer: (yes: boolean) => void }) {
    const confirm = useConfirm();
    return (
      <Button
        label="حذف الملف"
        onPress={() => {
          void confirm({ title: 'حذف الملف؟', message: 'لا يمكن التراجع.', confirmLabel: 'حذف', destructive: true }).then(onAnswer);
        }}
      />
    );
  }

  const renderAsker = (onAnswer: (yes: boolean) => void) =>
    wrap(
      <ConfirmProvider>
        <Asker onAnswer={onAnswer} />
      </ConfirmProvider>,
    );

  it('resolves true when confirmed', async () => {
    const onAnswer = jest.fn();
    await renderAsker(onAnswer);
    await fireEvent.press(screen.getByRole('button', { name: 'حذف الملف' }));
    expect(await screen.findByText('حذف الملف؟')).toBeOnTheScreen();
    expect(screen.getByText('لا يمكن التراجع.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'حذف' }));
    await waitFor(() => expect(onAnswer).toHaveBeenCalledWith(true));
    expect(screen.queryByText('حذف الملف؟')).toBeNull();
  });

  it('resolves false when cancelled', async () => {
    const onAnswer = jest.fn();
    await renderAsker(onAnswer);
    await fireEvent.press(screen.getByRole('button', { name: 'حذف الملف' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'إلغاء' }));
    await waitFor(() => expect(onAnswer).toHaveBeenCalledWith(false));
  });
});

describe('toast', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  function Shower() {
    const toast = useToast();
    return <Button label="أظهر" onPress={() => toast.show('تم الحفظ', 'success')} />;
  }

  it('shows a short message and hides it after a few seconds', async () => {
    await wrap(
      <ToastProvider>
        <Shower />
      </ToastProvider>,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'أظهر' }));
    expect(screen.getByText('تم الحفظ')).toBeOnTheScreen();
    await act(async () => {
      jest.advanceTimersByTime(4000);
    });
    expect(screen.queryByText('تم الحفظ')).toBeNull();
  });

  it('shows the newest message only', async () => {
    function Twice() {
      const toast = useToast();
      return (
        <Button
          label="مرتين"
          onPress={() => {
            toast.show('الأولى');
            toast.show('الثانية', 'error');
          }}
        />
      );
    }
    await wrap(
      <ToastProvider>
        <Twice />
      </ToastProvider>,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'مرتين' }));
    expect(screen.queryByText('الأولى')).toBeNull();
    expect(screen.getByText('الثانية')).toBeOnTheScreen();
  });
});
