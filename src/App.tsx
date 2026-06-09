import React, { useState, useEffect } from 'react';
import { Layout, Button, Input, message, Tree, Empty } from 'antd';
import { FolderOpenOutlined, FolderOutlined, FileMarkdownOutlined, SaveOutlined } from '@ant-design/icons';
import type { DataNode, EventDataNode } from 'antd/es/tree';
import type { DirectoryTreeProps } from 'antd/es/tree';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import type { FileItem } from './types';
import './App.css';

const { Header, Sider, Content } = Layout;
const { TextArea } = Input;
const { DirectoryTree } = Tree;

type FileTreeNode = DataNode & {
  isDirectory: boolean;
  children?: FileTreeNode[];
};

// Recursively update a node in the tree (by key) with new children
const updateTreeNode = (
  list: FileTreeNode[],
  targetKey: React.Key,
  children: FileTreeNode[],
): FileTreeNode[] =>
  list.map((node) => {
    if (node.key === targetKey) {
      return { ...node, children };
    }
    if (node.children) {
      return { ...node, children: updateTreeNode(node.children, targetKey, children) };
    }
    return node;
  });

const mapFilesToNodes = (fileList: FileItem[]): FileTreeNode[] =>
  fileList.map((file) => ({
    title: file.name,
    key: file.path,
    isLeaf: !file.isDirectory,
    isDirectory: file.isDirectory,
    icon: file.isDirectory ? <FolderOutlined /> : <FileMarkdownOutlined />,
  }));

const App: React.FC = () => {
  const [treeData, setTreeData] = useState<FileTreeNode[]>([]);
  const [content, setContent] = useState<string>('');
  const [currentFile, setCurrentFile] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string>('Untitled');
  const [rootPath, setRootPath] = useState<string>('');

  const listDir = async (dirPath: string): Promise<FileItem[]> => {
    try {
      const fileList = await window.ipcRenderer.invoke('list-dir', dirPath);
      return fileList;
    } catch (e) {
      message.error('Failed to load directory');
      console.error(e);
      return [];
    }
  };

  const loadRoot = async (dirPath: string) => {
    const fileList = await listDir(dirPath);
    setTreeData(mapFilesToNodes(fileList));
    setRootPath(dirPath);
  };

  useEffect(() => {
    const init = async () => {
      try {
        const defaultPath = await window.ipcRenderer.invoke('get-app-path');
        await loadRoot(defaultPath);
      } catch (e) {
        console.error('Failed to get default path', e);
      }
    };
    init();
  }, []);

  // Lazy-load children when a directory node is expanded
  const onLoadData = async (node: EventDataNode<FileTreeNode>): Promise<void> => {
    // If already has children, no need to fetch again
    if (node.children && node.children.length > 0) {
      return;
    }
    const childPath = node.key as string;
    const childFiles = await listDir(childPath);
    const childNodes = mapFilesToNodes(childFiles);
    setTreeData((origin) => updateTreeNode(origin, node.key, childNodes));
  };

  const loadFile = async (filePath: string) => {
    try {
      const fileContent = await window.ipcRenderer.invoke('read-file', filePath);
      setContent(fileContent);
      setCurrentFile(filePath);
      const name = filePath.split(/[/\\]/).pop() || 'Untitled';
      setFileName(name);
    } catch {
      message.error('Failed to load file');
    }
  };

  const saveFile = async () => {
    let filePath = currentFile;
    if (!filePath) {
      try {
        const savePath = await window.ipcRenderer.invoke('show-save-dialog', fileName);
        if (savePath) {
          filePath = savePath;
          setCurrentFile(filePath);
          if (rootPath) {
            await loadRoot(rootPath);
          }
          const name = filePath.split(/[/\\]/).pop() || fileName;
          setFileName(name);
        } else {
          return;
        }
      } catch (e: any) {
        console.error(e);
        message.error(`Failed to create file: ${e.message}`);
        return;
      }
    }

    if (!filePath) return;

    try {
      await window.ipcRenderer.invoke('save-file', filePath, content);
      message.success('File saved');
    } catch {
      message.error('Failed to save file');
    }
  };

  const onSelect: DirectoryTreeProps<FileTreeNode>['onSelect'] = (_keys, info) => {
    const node = info.node;
    if (node.isDirectory) {
      // Directories are expanded via the chevron / lazy load, do not open as file
      return;
    }
    loadFile(node.key as string);
  };

  return (
    <Layout style={{ height: '100vh' }}>
      <Sider width={250} theme="light" style={{ borderRight: '1px solid #f0f0f0' }}>
        <div style={{ padding: '16px', fontWeight: 'bold' }}>Files</div>
        {treeData.length > 0 ? (
          <DirectoryTree<FileTreeNode>
            onSelect={onSelect}
            loadData={onLoadData}
            treeData={treeData}
            switcherIcon={<FolderOpenOutlined />}
          />
        ) : (
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No files" />
        )}
      </Sider>
      <Layout style={{ flex: 1, minWidth: 0 }}>
        <Header style={{ background: '#fff', padding: '0 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid #f0f0f0' }}>
          <Input
            value={fileName}
            onChange={(e) => setFileName(e.target.value)}
            style={{ width: 300, fontSize: '1.2em', fontWeight: 'bold' }}
            variant="borderless"
            placeholder="Filename"
          />
          <Button type="primary" icon={<SaveOutlined />} onClick={saveFile}>
            Save
          </Button>
        </Header>
        <Content style={{ padding: '24px', background: '#fff', display: 'flex', gap: '12px', height: '100%', overflow: 'hidden' }}>
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', height: '100%', minWidth: 0 }}>
            <TextArea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              style={{ flex: 1, resize: 'none', height: '100%' }}
              placeholder="Type markdown here..."
            />
          </div>
          <div style={{ flex: 1, border: '1px solid #d9d9d9', borderRadius: '6px', padding: '12px', overflow: 'auto', height: '100%', minWidth: 0 }}>
            <div className="markdown-preview">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>
                {content}
              </ReactMarkdown>
            </div>
          </div>
        </Content>
      </Layout>
    </Layout>
  );
};

export default App;
