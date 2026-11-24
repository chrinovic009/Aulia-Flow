import { InfoButton } from '@/components/ui/info-button';
import type { InfobarContent } from '@/components/ui/infobar';

interface HeadingProps {
  title: string;
  description: string;
  infoContent?: InfobarContent;
}

export function Heading({ title, description, infoContent }: HeadingProps) {
  return (
    <div className='af-rise min-w-0'>
      <div className='flex items-center gap-2'>
        <h2 className='font-serif text-2xl font-semibold tracking-tight break-words sm:text-3xl'>{title}</h2>
        {infoContent && (
          <div className='pt-1'>
            <InfoButton content={infoContent} />
          </div>
        )}
      </div>
      <span aria-hidden className='af-gold-rule mt-2 mb-2 block' />
      {description && <p className='text-muted-foreground max-w-3xl text-sm'>{description}</p>}
    </div>
  );
}
