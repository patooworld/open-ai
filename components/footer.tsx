import Link from 'next/link'
import React from 'react'
import { SiGithub, SiX, SiFacebook, SiYoutube } from 'react-icons/si'
import { FaLinkedin } from 'react-icons/fa'
import { Button } from './ui/button'

const Footer: React.FC = () => {
  return (
    <footer className="w-fit p-1 md:p-2 fixed bottom-0 right-0 hidden lg:block">
      <div className="flex justify-end">
        <Button
          variant={'ghost'}
          size={'icon'}
          className="text-muted-foreground/50"
        >
          <Link href="https://linkedin.com/in/patooworld" target="_blank">
            <FaLinkedin size={18} />
          </Link>
        </Button>
       <Button
          variant={'ghost'}
          size={'icon'}
          className="text-muted-foreground/50"
        >
          <Link href="https://youtube.com/@patooworld" target="_blank">
            <SiYoutube size={18} />
          </Link>
        </Button>
        <Button
          variant={'ghost'}
          size={'icon'}
          className="text-muted-foreground/50"
        >
          <Link href="https://x.com/patooworld" target="_blank">
            <SiX size={18} />
          </Link>
        </Button>
        <Button
          variant={'ghost'}
          size={'icon'}
          className="text-muted-foreground/50"
        >
          <Link href="https://github.com/patooworld" target="_blank">
            <SiGithub size={18} />
          </Link>
        </Button>
        <Button
          variant={'ghost'}
          size={'icon'}
          className="text-muted-foreground/50"
        >
          <Link href="https://facebook.com/patooworld1" target="_blank">
            <SiFacebook size={18} />
          </Link>
        </Button>
      </div>
    </footer>
  )
}

export default Footer
