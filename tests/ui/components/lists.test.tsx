import { act, fireEvent, screen } from '@testing-library/react-native';

import { PaginationBar, SearchBox } from '@/components/ui';

import { renderWithProviders } from '../../utils/render';

describe('SearchBox', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('searches once typing pauses, trimmed', async () => {
    const onSearch = jest.fn();
    await renderWithProviders(<SearchBox onSearch={onSearch} placeholder="بحث باللوحة" />);
    await fireEvent.changeText(screen.getByLabelText('بحث باللوحة'), ' اب');
    await fireEvent.changeText(screen.getByLabelText('بحث باللوحة'), ' ابج ');
    expect(onSearch).not.toHaveBeenCalled();
    await act(() => jest.advanceTimersByTime(400));
    expect(onSearch).toHaveBeenCalledTimes(1);
    expect(onSearch).toHaveBeenCalledWith('ابج');
  });

  it('clears at once', async () => {
    const onSearch = jest.fn();
    await renderWithProviders(<SearchBox onSearch={onSearch} />);
    await fireEvent.changeText(screen.getByLabelText('بحث'), 'ابج');
    await fireEvent.press(screen.getByRole('button', { name: 'مسح البحث' }));
    expect(onSearch).toHaveBeenCalledWith('');
    expect(screen.getByLabelText('بحث')).toHaveDisplayValue('');
  });
});

describe('PaginationBar', () => {
  it('moves between pages and stops at the ends', async () => {
    const onChange = jest.fn();
    const { rerender } = await renderWithProviders(<PaginationBar page={1} totalPages={3} totalCount={1250} onChange={onChange} />);
    expect(screen.getByText('صفحة 1 من 3')).toBeOnTheScreen();
    expect(screen.getByText('1,250 عنصر')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'السابق' })).toBeDisabled();
    await fireEvent.press(screen.getByRole('button', { name: 'التالي' }));
    expect(onChange).toHaveBeenCalledWith(2);
    await fireEvent.press(screen.getByRole('button', { name: 'الصفحة 3' }));
    expect(onChange).toHaveBeenCalledWith(3);

    await rerender(<PaginationBar page={3} totalPages={3} onChange={onChange} />);
    expect(screen.getByRole('button', { name: 'التالي' })).toBeDisabled();
  });

  it('is hidden for a single page', async () => {
    await renderWithProviders(<PaginationBar page={1} totalPages={1} onChange={jest.fn()} />);
    expect(screen.queryByText(/صفحة/)).toBeNull();
  });
});
