#!/usr/bin/env python3
"""
Arabic PDF OCR Script
This script converts a PDF to images and extracts Arabic text using Tesseract OCR.
"""

import os
import sys
import zipfile
import urllib.request
from pathlib import Path
import pytesseract
from pdf2image import convert_from_path
from PIL import Image

def setup_poppler():
    """
    Download and setup Poppler binaries if not available.
    """
    # Check for different possible Poppler paths
    possible_paths = [
        Path("poppler") / "Library" / "bin",
        Path("poppler-23.08.0") / "Library" / "bin",
        Path("Release-23.08.0-0") / "poppler-23.08.0" / "Library" / "bin"
    ]
    
    for poppler_bin in possible_paths:
        if poppler_bin.exists():
            print(f"✓ Found Poppler at: {poppler_bin}")
            return str(poppler_bin)
    
    print("🔄 Downloading Poppler binaries...")
    try:
        # Download portable Poppler
        url = "https://github.com/oschwartz10612/poppler-windows/releases/download/v23.08.0-0/Release-23.08.0-0.zip"
        zip_path = "poppler.zip"
        
        urllib.request.urlretrieve(url, zip_path)
        print("✓ Downloaded Poppler")
        
        # Extract Poppler
        with zipfile.ZipFile(zip_path, 'r') as zip_ref:
            zip_ref.extractall(".")
        
        os.remove(zip_path)
        print("✓ Extracted Poppler binaries")
        
        # Try to find the extracted path
        for poppler_bin in possible_paths:
            if poppler_bin.exists():
                print(f"✓ Located Poppler at: {poppler_bin}")
                return str(poppler_bin)
        
        print("❌ Failed to locate Poppler binaries after extraction")
        return None
            
    except Exception as e:
        print(f"❌ Error downloading Poppler: {e}")
        return None

def setup_tesseract():
    """
    Setup Tesseract path for Windows.
    Adjust this path if Tesseract is installed in a different location.
    """
    # Common Tesseract installation paths on Windows
    possible_paths = [
        r"C:\Program Files\Tesseract-OCR\tesseract.exe",
        r"C:\Program Files (x86)\Tesseract-OCR\tesseract.exe",
        r"C:\Users\pc\AppData\Local\Programs\Tesseract-OCR\tesseract.exe"
    ]
    
    for path in possible_paths:
        if os.path.exists(path):
            pytesseract.pytesseract.tesseract_cmd = path
            print(f"✓ Found Tesseract at: {path}")
            return True
    
    # If not found in common paths, try to use from PATH
    try:
        pytesseract.get_tesseract_version()
        print("✓ Using Tesseract from system PATH")
        return True
    except:
        print("❌ Tesseract not found. Please install Tesseract or update the path in the script.")
        return False

def check_arabic_language():
    """
    Check if Arabic language pack is available in Tesseract.
    """
    try:
        languages = pytesseract.get_languages()
        if 'ara' in languages:
            print("✓ Arabic language pack is available")
            return True
        else:
            print("❌ Arabic language pack not found. Available languages:", languages)
            return False
    except Exception as e:
        print(f"❌ Error checking languages: {e}")
        return False

def pdf_to_text(pdf_path, output_path=None, language='ara', poppler_path=None):
    """
    Convert PDF to text using OCR with specified language.
    
    Args:
        pdf_path (str): Path to the input PDF file
        output_path (str): Path for the output text file (optional)
        language (str): Tesseract language code (default: 'ara' for Arabic)
        poppler_path (str): Path to Poppler binaries (optional)
    """
    pdf_path = Path(pdf_path)
    
    if not pdf_path.exists():
        print(f"❌ PDF file not found: {pdf_path}")
        return False
    
    if output_path is None:
        output_path = pdf_path.with_suffix('.txt')
    
    print(f"📄 Processing PDF: {pdf_path}")
    print(f"💾 Output will be saved to: {output_path}")
    
    try:
        # Convert PDF to images
        print("🔄 Converting PDF to images...")
        if poppler_path:
            images = convert_from_path(str(pdf_path), dpi=300, poppler_path=poppler_path)
        else:
            images = convert_from_path(str(pdf_path), dpi=300)
        print(f"✓ Converted {len(images)} pages to images")
        
        # Extract text from each page
        all_text = []
        
        for i, image in enumerate(images, 1):
            print(f"🔍 Processing page {i}/{len(images)}...")
            
            # OCR configuration for better Arabic text recognition
            custom_config = r'--oem 3 --psm 6 -l ' + language
            
            try:
                # Extract text from image
                text = pytesseract.image_to_string(image, config=custom_config)
                
                if text.strip():
                    all_text.append(f"\n--- Page {i} ---\n")
                    all_text.append(text)
                    print(f"✓ Extracted {len(text.strip())} characters from page {i}")
                else:
                    print(f"⚠️ No text found on page {i}")
                    
            except Exception as e:
                print(f"❌ Error processing page {i}: {e}")
                continue
        
        # Save extracted text
        if all_text:
            with open(output_path, 'w', encoding='utf-8') as f:
                f.write(''.join(all_text))
            
            total_chars = len(''.join(all_text))
            print(f"✅ OCR completed successfully!")
            print(f"📊 Total characters extracted: {total_chars}")
            print(f"💾 Text saved to: {output_path}")
            return True
        else:
            print("❌ No text was extracted from the PDF")
            return False
            
    except Exception as e:
        print(f"❌ Error during PDF processing: {e}")
        return False

def main():
    """
    Main function to run the OCR process.
    """
    print("🚀 Arabic PDF OCR Script")
    print("=" * 50)
    
    # Setup Tesseract
    if not setup_tesseract():
        return 1
    
    # Setup Poppler
    poppler_path = setup_poppler()
    
    # Check Arabic language availability
    if not check_arabic_language():
        return 1
    
    # Define PDF file path
    pdf_file = "source.pdf"
    
    if not os.path.exists(pdf_file):
        print(f"❌ PDF file '{pdf_file}' not found in current directory")
        print("📁 Current directory contents:")
        for item in os.listdir('.'):
            print(f"   - {item}")
        return 1
    
    # Process the PDF
    success = pdf_to_text(pdf_file, language='ara', poppler_path=poppler_path)
    
    if success:
        print("\n🎉 OCR process completed successfully!")
        print("📖 You can now open the generated text file to view the extracted Arabic text.")
    else:
        print("\n❌ OCR process failed. Please check the error messages above.")
        return 1
    
    return 0

if __name__ == "__main__":
    sys.exit(main())