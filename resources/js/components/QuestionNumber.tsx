export default function QuestionNumber({ questionNo }: { questionNo: number }) {
    return (
        <span className="inline-flex shrink-0 items-baseline gap-1.5 whitespace-nowrap text-sm font-bold lg:text-xl">
            第<strong className="text-3xl leading-none font-black tabular-nums lg:text-5xl">{questionNo}</strong>問
        </span>
    );
}
