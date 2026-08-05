# multi-processor 多模态预处理

把非文本输入转成文本描述后再进主链路（`runReply`：intercept → translate → memory → CS Agent），主链路只处理文本。

- `text/`：文本规整（去空白、表情、超长截断）
- `image/`：图片转述（VLM）；识别"仅图片无文字说明"场景，交给话术库走 `meaningless_image` 族自动回复
- `speech/`：语音转文本（ASR）
- `video/`：抽帧 + 音轨，复用 image/speech 能力

注意：这里的"输入模态"与对外契约 `input_type`（0=自动发出 / 1=转人工 / 2=转人工+AI建议，回复处置语义）**无关**，命名勿混用。

一期仅 text 进链路，image/speech/video 为二期。
