# 用库存学 pytest

在 VS Code 中打开解压后的 stock-pytest 文件夹。在这个目录打开终端。如果本机项目已配好 .venv，运行 source .venv/bin/activate 后即可开始，无需再安装。

第一次解压时，用 Python 3.12 创建虚拟环境。macOS 上如果 python3 已指向 3.12，可以用 python3 替换 python3.12。

    python3.12 -m venv .venv
    source .venv/bin/activate
    python -m pip install -r requirements.txt

Windows 下前两行分别用 py -3.12 -m venv .venv 和 .venv\Scripts\activate.bat（命令提示符）。VS Code 中选择 .venv 解释器。安装依赖后，所有练习只依赖本地数据和模拟接口。

## 先复现第 8 块

    python runner.py

看到“收尾”“最终库存 15”“步骤 3”。runner.py 使用第 8 块的完整实现，flow.json 使用加上第三步后的练习数据。这个项目单独保存，不会动你的积木作业。

## 同一个错误，两种运行方式

三条独立流程均从 10 开始。chain 依次减 2、加 5、加 2，restock 加 5，clear 扣 10。demo_data.py 故意把 chain 第一步的预期写成 9，只影响本演示。

1. 运行 python demo_loop.py。第一条实际为 8，断言失败，打印收尾后中断，后两条没有执行。
2. 运行 python -m pytest -v demo_pytest.py。看到 1 failed, 2 passed。第一条内部的后两步仍然不会执行。
3. 把 demo_data.py 最后一行的 9 改成 8，保存。保留同一项目的 .pytest_cache 和测试名称。
4. 运行 python -m pytest --lf -v demo_pytest.py。只有 chain 重跑，另外两条标记为 deselected。
5. 再运行 python -m pytest -v demo_pytest.py。这次三条都通过。

## 逐关练习

打开网页“动手练”标明的文件，按 TODO 补全并保存。网页草稿和本地文件分别保存。先只运行当前关的命令，其他关还有未完成的代码。两个 demo 要用上面的命令单独运行。
