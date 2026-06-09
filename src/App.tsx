import React, { useState, useEffect } from 'react';
import { Layout, Button, Input, message, Tree, Empty } from 'antd';
import { FolderOpenOutlined, FileMarkdownOutlined, SaveOutlined } from '@ant-design/icons';
import type { DirectoryTreeProps } from 'antd/es/tree';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import type { FileItem } from './types';
import './App.css';

const { Header, Sider, Content } = Layout;
const { TextArea } = Input;
const { DirectoryTree } = Tree;

interface TreeNodeData {
  title: string;
  key: string;
  isLeaf: boolean;
  icon: React.ReactNode;
  children?: TreeNodeData[];
  isLoaded?: boolean;
}

const App: React.FC = () => {
  const [fileTree, setFileTree] = useState<FileItem[]>([]);
  const [content, setContent] = useState<string>('');
  const [currentFile, setCurrentFile] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string>('Untitled');

  useEffect(() => {
    const init = async () => {
        try {
            const defaultPath = await window.ipcRenderer.invoke('get-app-path');
            loadRootDirectory(defaultPath);
        } catch (e) {
            console.error('Failed to get default path', e);
        }
    };
    init(); 
  }, []);

  const loadDirectory = async (dirPath: string): Promise<FileItem[]> => {
    try {
        const fileList = await window.ipcRenderer.invoke('list-dir', dirPath);
        return fileList;
    } catch (e) {
        message.error('Failed to load directory');
        console.error(e);
        return [];
    }
  };

  const loadRootDirectory = async (dirPath: string) => {
    const fileList = await loadDirectory(dirPath);
    setFileTree(fileList);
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
                   const defaultPath = await window.ipcRenderer.invoke('get-app-path');
                   loadRootDirectory(defaultPath);
                   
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

  const convertToTreeData = (items: FileItem[]): TreeNodeData[] => {
    return items.map(item => ({
      title: item.name,
      key: item.path,
      isLeaf: !item.isDirectory,
      icon: item.isDirectory ? <FolderOpenOutlined /> : <FileMarkdownOutlined />,
      children: item.children ? convertToTreeData(item.children) : undefined,
      isLoaded: !!item.children
    }));
  };

  const updateTreeChildren = (
    tree: FileItem[],
    targetPath: string,
    children: FileItem[]
  ): FileItem[] => {
    return tree.map(item => {
      if (item.path === targetPath) {
        return { ...item, children };
      }
      if (item.children) {
        return {
          ...item,
          children: updateTreeChildren(item.children, targetPath, children)
        };
      }
      return item;
    });
  };

  const onExpand: DirectoryTreeProps['onExpand'] = async (expandedKeys, info) => {
    const node = info.node as unknown as TreeNodeData;
    if (!node.isLeaf && !node.isLoaded) {
      const dirPath = node.key as string;
      const children = await loadDirectory(dirPath);
      setFileTree(prevTree => updateTreeChildren(prevTree, dirPath, children));
    }
  };

  const onSelect: DirectoryTreeProps['onSelect'] = (_keys, info) => {
    const node = info.node as unknown as TreeNodeData;
    if (!node.isLeaf) {
        return;
    }
    loadFile(node.key as string);
  };

  const treeData = convertToTreeData(fileTree);

  return (
    <Layout style={{ height: '100vh' }}>
      <Sider width={250} theme="light" style={{ borderRight: '1px solid #f0f0f0' }}>
        <div style={{ padding: '16px', fontWeight: 'bold' }}>Files</div>
        <DirectoryTree
            onSelect={onSelect}
            treeData={treeData}
            onExpand={onExpand}
        />
        {fileTree.length === 0 && <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No files" />}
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
                    onChange={e => setContent(e.target.value)} 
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
