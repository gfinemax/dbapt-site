import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { Editor } from "@tiptap/react";
import { describe, expect, it, vi } from "vitest";
import { NoticeRichContent, NoticeRichEditor } from "@/components/news/notice-rich-editor";

const videoId = "abcdefghijk";
const otherVideoId = "lmnopqrstuv";
const content = '<p>앞 문단</p><p>뒤 문단</p>';
const uploadImage = async () => ({ url: "/uploads/body.png" });

describe("free board body media", () => {
  it("inserts, reloads, moves and removes a single video without deleting adjacent text", async () => {
    const onChange = vi.fn<(html: string) => void>();
    const props = { freeBoard: true, onChange, onUploadImage: uploadImage, ariaLabel: "본문", placeholder: "" };
    const { unmount } = render(<NoticeRichEditor {...props} value={content} />);
    const editor = await screen.findByRole("textbox", { name: "본문" }) as HTMLElement & { editor: Editor };
    act(() => { editor.editor.commands.setTextSelection(5); });
    fireEvent.click(screen.getByRole("button", { name: "유튜브 삽입" }));
    const dialog = screen.getByRole("dialog");
    const address = within(dialog).getByLabelText("유튜브 주소");
    fireEvent.change(address, { target: { value: "https://example.org/watch?v=abcdefghijk" } });
    fireEvent.click(within(dialog).getByRole("button", { name: /^삽입$/ }));
    expect(within(dialog).getByRole("alert")).toHaveTextContent("올바른 유튜브 주소");
    fireEvent.change(address, { target: { value: `https://youtu.be/${videoId}` } });
    fireEvent.click(within(dialog).getByRole("button", { name: /^삽입$/ }));
    const saved = onChange.mock.lastCall?.[0] || "";
    expect(saved).toContain(`<p>앞 문단</p><div data-notice-youtube="${videoId}"></div><p>뒤 문단</p>`);
    unmount();

    render(<NoticeRichEditor {...props} value={saved} />);
    const reopened = await screen.findByRole("textbox", { name: "본문" }) as HTMLElement & { editor: Editor };
    expect(within(reopened).getByText("유튜브 동영상")).toBeInTheDocument();
    act(() => { reopened.editor.commands.setTextSelection(1); });
    fireEvent.click(screen.getByRole("button", { name: "유튜브 삽입" }));
    const moveDialog = screen.getByRole("dialog");
    expect(within(moveDialog).getByLabelText("유튜브 주소")).toHaveValue(`https://youtu.be/${videoId}`);
    fireEvent.change(within(moveDialog).getByLabelText("유튜브 주소"), { target: { value: `https://youtu.be/${otherVideoId}` } });
    fireEvent.click(within(moveDialog).getByRole("button", { name: "이 위치에 배치" }));
    const moved = onChange.mock.lastCall?.[0] || "";
    expect(moved).toContain(`<div data-notice-youtube="${otherVideoId}"></div><p>앞 문단</p><p>뒤 문단</p>`);
    expect(moved).not.toContain(videoId);
    fireEvent.click(screen.getByRole("button", { name: "유튜브 삽입" }));
    fireEvent.click(screen.getByRole("button", { name: "영상 삭제" }));
    expect(onChange.mock.lastCall?.[0]).toBe(content);
  });

  it("renders the legacy video after its matching link and preserves author formatting", () => {
    const { container } = render(
      <NoticeRichContent
        freeBoard
        legacyYouTubeVideoId={videoId}
        content={`<h2>제목</h2><p><mark style="background-color:rgb(255, 187, 38)">강조</mark> <s>취소선</s></p>
          <p><a href="https://www.youtube.com/watch?v=${videoId}&amp;t=42">영상 보기</a></p>
          <p><span data-font-size="18px" style="color:rgb(0, 144, 255)">뒷 문단</span><img src="/uploads/body.png" data-width="50" /></p>`}
      />,
    );
    const player = screen.getByTitle("유튜브 동영상").parentElement;
    expect(player).toHaveClass("max-w-[640px]", "aspect-video");
    expect(player?.previousElementSibling).toHaveTextContent("영상 보기");
    expect(player?.nextElementSibling).toHaveTextContent("뒷 문단");
    expect(screen.getByRole("heading", { name: "제목" })).toBeInTheDocument();
    expect(screen.getByText("강조").tagName).toBe("MARK");
    expect(screen.getByText("취소선").tagName).toBe("S");
    expect(screen.getByText("뒷 문단")).toHaveStyle({ fontSize: "18px", color: "rgb(0, 144, 255)" });
    expect(screen.getByRole("img")).toHaveStyle({ width: "50%" });
    expect(container.querySelector(".notice-rich-content")).not.toHaveClass("max-sm:[&_img]:!w-full");
  });

  it("renders only one trusted player and falls back after body text for unplaced legacy videos", () => {
    const { rerender } = render(
      <NoticeRichContent freeBoard legacyYouTubeVideoId={videoId} content="기존 글 본문" />,
    );
    expect(screen.getByTitle("유튜브 동영상").parentElement?.previousElementSibling).toHaveTextContent("기존 글 본문");
    rerender(<NoticeRichContent freeBoard legacyYouTubeVideoId={videoId} content={
      `<p>앞 문단</p><div data-notice-youtube="${otherVideoId}"></div><iframe src="https://example.org"></iframe>
       <div data-notice-youtube="${videoId}"></div><p>뒤 문단</p>`
    } />);
    expect(screen.getByTitle("유튜브 동영상")).toHaveAttribute("src", `https://www.youtube-nocookie.com/embed/${otherVideoId}?rel=0`);
    expect(document.querySelectorAll("iframe")).toHaveLength(1);
  });

  it("reopens images from older posts with the width stored in inline styles", async () => {
    render(<NoticeRichEditor freeBoard value='<p><img src="/uploads/body.png" alt="이전 이미지" style="max-width:100%;width:45%;" /></p>'
      onChange={vi.fn()} onUploadImage={uploadImage} ariaLabel="본문" placeholder="" />);
    const editor = await screen.findByRole("textbox", { name: "본문" }) as HTMLElement & { editor: Editor };
    expect(editor.editor.getHTML()).toContain('data-width="45"');
  });

  it("waits for uploads and reports failures without discarding successful images", async () => {
    let complete!: (result: { url: string }) => void;
    const pendingUpload = new Promise<{ url: string }>((resolve) => { complete = resolve; });
    const onImageUploadPending = vi.fn();
    const onChange = vi.fn();
    const upload = vi.fn().mockReturnValueOnce(pendingUpload).mockRejectedValueOnce(new Error("failed"));
    render(<NoticeRichEditor freeBoard value={content} onChange={onChange} onUploadImage={upload}
      onImageUploadPending={onImageUploadPending} ariaLabel="본문" placeholder="" />);
    await screen.findByRole("textbox", { name: "본문" });
    fireEvent.change(screen.getByLabelText("본문 이미지 선택"), {
      target: { files: [new File([""], "ok.png", { type: "image/png" }), new File([""], "fail.png", { type: "image/png" })] },
    });
    expect(onImageUploadPending).toHaveBeenLastCalledWith(true);
    expect(onChange).not.toHaveBeenCalled();
    await act(async () => { complete({ url: "/uploads/body.png" }); });
    await waitFor(() => expect(onImageUploadPending).toHaveBeenLastCalledWith(false));
    expect(onChange.mock.lastCall?.[0]).toContain('src="/uploads/body.png"');
    expect(screen.getByRole("alert")).toHaveTextContent("업로드하지 못한 이미지");
  });
});
